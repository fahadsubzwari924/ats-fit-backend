import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { ResumeGeneration } from '../../../../database/entities/resume-generations.entity';
import type {
  DecisionsSnapshot,
  SavedDecisions,
} from '../interfaces/generation-decisions-store.interface';

/**
 * The J6 columns of `resume_generations`. A save is one conditional UPDATE
 * on the version the client saw (and the template the PDF was built with),
 * so two tabs can't overwrite each other's decisions.
 */
@Injectable()
export class GenerationDecisionsRepository {
  constructor(
    @InjectRepository(ResumeGeneration)
    private readonly generations: Repository<ResumeGeneration>,
  ) {}

  /** The stored effective PDF and version; null when not the user's. */
  async findSnapshot(
    generationId: string,
    userId: string,
  ): Promise<DecisionsSnapshot | null> {
    const row = await this.generations.findOne({
      where: { id: generationId, user_id: userId },
      select: ['id', 'effective_pdf_s3_key', 'decisions_version'],
    });
    if (!row) return null;
    return {
      effectivePdfKey: row.effective_pdf_s3_key ?? null,
      version: row.decisions_version ?? 0,
    };
  }

  /** True when saved; false when the version or template moved meanwhile. */
  async save(
    generationId: string,
    userId: string,
    saved: SavedDecisions,
  ): Promise<boolean> {
    const outcome = await this.generations
      .createQueryBuilder()
      .update(ResumeGeneration)
      .set({
        change_decisions: saved.decisions,
        effective_pdf_s3_key: saved.effectivePdf?.key ?? null,
        effective_page_count: saved.effectivePdf?.pageCount ?? null,
        effectiveMatchScoreAfter: saved.matchScoreAfter,
        decisions_version: () => 'decisions_version + 1',
      })
      .where('id = :generationId AND user_id = :userId', {
        generationId,
        userId,
      })
      .andWhere('decisions_version = :expectedVersion', {
        expectedVersion: saved.expectedVersion,
      })
      .andWhere('template_id IS NOT DISTINCT FROM :templateId', {
        templateId: saved.templateId,
      })
      .execute();
    return (outcome.affected ?? 0) > 0;
  }
}
