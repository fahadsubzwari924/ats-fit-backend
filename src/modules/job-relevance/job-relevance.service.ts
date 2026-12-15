import { Inject, Injectable, Logger, forwardRef } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JobRelevanceCacheService } from './cache/job-relevance-cache.service';
import { JobRelevanceKeywordFastPathService } from './fast-path/job-relevance-keyword-fast-path.service';
import { JobRelevanceLlmClient } from './clients/job-relevance-llm.client';
import { JOB_RELEVANCE_CONSTANTS } from './constants/job-relevance.constants';
import { JobRelevanceEngine } from './enums/job-relevance-engine.enum';
import { JobRelevanceVerdict } from './enums/job-relevance-verdict.enum';
import { JobRelevanceDimensionLabel } from './enums/job-relevance-dimension-label.enum';
import { JobRelevanceSkipReason } from './enums/job-relevance-skip-reason.enum';
import type { JobRelevanceResult } from './interfaces/job-relevance.interface';
import type {
  JobRelevanceInput,
  JobRelevanceProfileSource,
} from './interfaces/job-relevance-input.interface';
import type { JobRelevanceCacheScope } from './interfaces/job-relevance-cache-scope.interface';
import type { UserContext } from '../resume-tailoring/interfaces/user-context.interface';
import type { UserContext as AuthUserContext } from '../auth/types/user-context.type';
import { RateLimitService } from '../rate-limit/rate-limit.service';
import { FeatureType } from '../../database/entities/usage-tracking.entity';

@Injectable()
export class JobRelevanceService {
  private readonly logger = new Logger(JobRelevanceService.name);

  constructor(
    private readonly cache: JobRelevanceCacheService,
    private readonly fastPath: JobRelevanceKeywordFastPathService,
    private readonly llm: JobRelevanceLlmClient,
    private readonly config: ConfigService,
    // forwardRef matches the module-level forwardRef on RateLimitModule —
    // both ends of a cyclic dep need the deferral so Nest can resolve the
    // provider after the cycle settles. See job-relevance.module.ts.
    @Inject(forwardRef(() => RateLimitService))
    private readonly rateLimit: RateLimitService,
  ) {}

  async score(input: JobRelevanceInput): Promise<JobRelevanceResult> {
    if (!this.isEnabled()) {
      return this.handleSkipped(input, JobRelevanceSkipReason.FEATURE_DISABLED);
    }
    if (input.profile.kind === 'none') {
      return this.handleSkipped(input, JobRelevanceSkipReason.NO_PROFILE);
    }

    const profileText = this.flattenProfile(input.profile);
    if (!profileText.trim()) {
      return this.handleSkipped(input, JobRelevanceSkipReason.EMPTY_PROFILE);
    }

    const cacheKey = this.cache.buildKey(
      this.buildCacheScope(input),
      input.jobDescription,
    );

    // Quota check — applies to both callers (standalone /relevance endpoint
    // AND the orchestrator-internal call inside generateOptimizedResume).
    // Cache hits never burn quota (they bypass the LLM), so we defer the
    // hard gate until AFTER the cache lookup. Guests (no user context) skip
    // the check — they're blocked at the route guard layer.
    const remainingBefore = await this.checkRemainingFitChecks(input);

    const cached = await this.cache.get(cacheKey);
    if (cached) {
      const hit: JobRelevanceResult = this.applyHardRequirementOverride({
        ...cached,
        engine: JobRelevanceEngine.CACHE_HIT,
        cacheKey,
      });
      this.log(input, hit);
      return this.withFitCheckUsage(hit, remainingBefore, false);
    }

    if (remainingBefore !== null && remainingBefore <= 0) {
      // Quota exhausted — return the UNAVAILABLE sentinel. Callers treat
      // this the same as FEATURE_DISABLED / NO_PROFILE today: standalone
      // endpoint surfaces it; orchestrator FE removes the Fit Score step.
      const exhausted = this.handleSkipped(
        input,
        JobRelevanceSkipReason.QUOTA_EXHAUSTED,
      );
      return this.withFitCheckUsage(exhausted, remainingBefore, false);
    }

    const fast = this.fastPath.tryScore(profileText, input.jobDescription);
    if (fast) {
      const result: JobRelevanceResult = this.applyHardRequirementOverride({
        ...fast,
        cacheKey,
      });
      await this.cache.set(cacheKey, result);
      this.log(input, result);
      return this.withFitCheckUsage(result, remainingBefore, false);
    }

    const llmResult = await this.llm.score({
      profileText,
      jobPosition: input.jobPosition,
      companyName: input.companyName,
      jobDescription: input.jobDescription,
      abortSignal: input.abortSignal,
    });

    const final: JobRelevanceResult = this.applyHardRequirementOverride({
      ...llmResult,
      cacheKey,
    });
    const isFitCheckUsed = final.engine === JobRelevanceEngine.LLM;
    if (isFitCheckUsed) {
      await this.cache.set(cacheKey, final);
      // Record usage only when we actually called the LLM. Cache hits and
      // fast-path skips do not consume quota.
      await this.recordFitCheck(input);
    }
    this.log(input, final);
    return this.withFitCheckUsage(final, remainingBefore, isFitCheckUsed);
  }

  private buildCacheScope(input: JobRelevanceInput): JobRelevanceCacheScope {
    const { profile } = input;
    return {
      userId: input.userContext?.userId ?? null,
      extractId: profile.kind === 'none' ? null : (profile.extractId ?? null),
      profileVersion: profile.kind === 'enriched' ? profile.profileVersion : 0,
    };
  }

  /**
   * Returns the fit checks left before this request, or `null` for guests.
   */
  private async checkRemainingFitChecks(
    input: JobRelevanceInput,
  ): Promise<number | null> {
    if (!input.userContext?.userId) return null;
    const usage = await this.rateLimit.checkRateLimit(
      this.toRateLimitContext(input.userContext),
      FeatureType.JOB_RELEVANCE_SCORE,
    );
    return usage.remaining;
  }

  /**
   * Errors recording usage are logged but do not fail the response — the
   * user already got a valid relevance result.
   */
  private async recordFitCheck(input: JobRelevanceInput): Promise<void> {
    if (!input.userContext?.userId) return;
    try {
      await this.rateLimit.recordUsage(
        this.toRateLimitContext(input.userContext),
        FeatureType.JOB_RELEVANCE_SCORE,
      );
    } catch (recordError) {
      this.logger.warn(
        `Failed to record JOB_RELEVANCE_SCORE usage for user ${input.userContext.userId}: ${(recordError as Error).message}`,
      );
    }
  }

  /**
   * The resume-domain context carries everything the rate limiter reads
   * (userId, plan, userType); HTTP callers also carry ip/user agent at
   * runtime. Same narrowing the batch processor uses.
   */
  private toRateLimitContext(userContext: UserContext): AuthUserContext {
    return userContext as unknown as AuthUserContext;
  }

  /**
   * Adds the per-request quota fields. Applied after caching so they are
   * never shared through the cache.
   */
  private withFitCheckUsage(
    result: JobRelevanceResult,
    remainingBefore: number | null,
    isFitCheckUsed: boolean,
  ): JobRelevanceResult {
    if (remainingBefore === null) return result;
    return {
      ...result,
      fitCheckUsed: isFitCheckUsed,
      fitChecksRemaining: Math.max(
        0,
        remainingBefore - (isFitCheckUsed ? 1 : 0),
      ),
    };
  }

  /**
   * Hard-requirement guard: when the techStack dimension is labelled Mismatch
   * (score ≤ 39), the composite verdict is forced to LOW regardless of the
   * other dimensions. Tech-stack mismatch on a tech role means the candidate
   * cannot realistically apply, so role-type or experience-level alignment
   * must not be allowed to pull the verdict up.
   */
  private applyHardRequirementOverride(
    result: JobRelevanceResult,
  ): JobRelevanceResult {
    if (
      result.dimensions.techStack.label === JobRelevanceDimensionLabel.MISMATCH
    ) {
      return { ...result, verdict: JobRelevanceVerdict.LOW };
    }
    return result;
  }

  private isEnabled(): boolean {
    return (
      this.config.get<string>(JOB_RELEVANCE_CONSTANTS.FEATURE_FLAG_ENV) ===
      'true'
    );
  }

  private flattenProfile(source: JobRelevanceProfileSource): string {
    if (source.kind === 'enriched' || source.kind === 'extracted') {
      try {
        return JSON.stringify(source.content);
      } catch {
        return '';
      }
    }
    if (source.kind === 'raw-text') return source.text;
    return '';
  }

  /**
   * Builds the UNAVAILABLE sentinel returned when scoring can't run. The
   * historical behavior (score=100, verdict=HIGH) was actively misleading —
   * it surfaced as "100% fit" in the UI even when the feature was disabled
   * or the user had no resume. The new sentinel uses a distinct verdict
   * (`UNAVAILABLE`) and tags the cause via `unavailableReason` so the FE
   * can render targeted guidance.
   *
   * Dimension scores are set to `SKIPPED.DIMENSION_SCORE` with MISMATCH
   * labels — they're never meant to be displayed when the verdict is
   * UNAVAILABLE, but the interface requires populated dimensions.
   */
  private buildSkipped(reason: JobRelevanceSkipReason): JobRelevanceResult {
    const { COMPOSITE_SCORE, DIMENSION_SCORE } =
      JOB_RELEVANCE_CONSTANTS.SKIPPED;
    return {
      score: COMPOSITE_SCORE,
      verdict: JobRelevanceVerdict.UNAVAILABLE,
      dimensions: {
        techStack: {
          score: DIMENSION_SCORE,
          label: JobRelevanceDimensionLabel.MISMATCH,
        },
        roleType: {
          score: DIMENSION_SCORE,
          label: JobRelevanceDimensionLabel.MISMATCH,
        },
        experienceLevel: {
          score: DIMENSION_SCORE,
          label: JobRelevanceDimensionLabel.MISMATCH,
        },
      },
      gaps: [],
      strengths: [],
      engine: JobRelevanceEngine.SKIPPED,
      model: null,
      latencyMs: 0,
      cacheKey: null,
      computedAt: new Date().toISOString(),
      acknowledgedLowFit: false,
      unavailableReason: reason,
    };
  }

  /**
   * Build the sentinel AND log it. Previously the three early `buildSkipped()`
   * returns in `score()` short-circuited before `log()` was reached, leaving
   * production silent about why the feature was a no-op. Funneling through
   * here guarantees every skipped path is observable.
   */
  private handleSkipped(
    input: JobRelevanceInput,
    reason: JobRelevanceSkipReason,
  ): JobRelevanceResult {
    const result = this.buildSkipped(reason);
    this.log(input, result);
    return result;
  }

  private log(input: JobRelevanceInput, result: JobRelevanceResult): void {
    const reasonSuffix = result.unavailableReason
      ? ` reason=${result.unavailableReason}`
      : '';
    this.logger.log(
      `[JobRelevance] user=${input.userContext?.userId ?? 'anon'} engine=${result.engine} score=${result.score} verdict=${result.verdict} latencyMs=${result.latencyMs} cacheKey=${result.cacheKey ?? 'none'}${reasonSuffix}`,
    );
  }
}
