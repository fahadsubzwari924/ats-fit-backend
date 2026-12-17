import { TailoringQuestion } from '../../../database/entities/tailoring-session.entity';
import { Experience } from '../../resume-tailoring/interfaces/resume-extracted-keywords.interface';
import { listExperienceBullets } from '../../resume-tailoring/utils/experience-bullets.util';
import {
  ResumePaperBullet,
  ResumePaperExperience,
} from '../interfaces/resume-paper.interface';

const textOrNull = (value: string | null | undefined): string | null =>
  value?.trim() ? value.trim() : null;

const questionKey = (experienceIndex: number, bulletIndex: number): string =>
  `${experienceIndex}:${bulletIndex}`;

/** Profile questions by "experience:bullet"; the first question wins. */
export function indexQuestionsByBullet(
  questions: TailoringQuestion[],
): Map<string, TailoringQuestion> {
  const byBullet = new Map<string, TailoringQuestion>();
  for (const question of questions) {
    const key = questionKey(
      question.workExperienceIndex,
      question.bulletPointIndex,
    );
    if (!byBullet.has(key)) byBullet.set(key, question);
  }
  return byBullet;
}

/**
 * Original bullet → rewritten bullet. Enrichment replaces bullets in place,
 * so the same position in responsibilities / achievements is the same line.
 */
function mapRewrittenBullets(
  original: Experience,
  enriched: Experience | undefined,
): Map<string, string> {
  const rewrites = new Map<string, string>();
  if (!enriched) return rewrites;
  for (const field of ['responsibilities', 'achievements'] as const) {
    const before = original[field] ?? [];
    const after = enriched[field] ?? [];
    if (before.length !== after.length) continue;
    before.forEach((line, i) => {
      if (after[i] && after[i] !== line) rewrites.set(line, after[i]);
    });
  }
  return rewrites;
}

function toBullet(
  text: string,
  index: number,
  question: TailoringQuestion | undefined,
  rewrites: Map<string, string>,
): ResumePaperBullet {
  const answerText = textOrNull(question?.userResponse);
  return {
    index,
    text,
    questionId: question?.id ?? null,
    answered: question?.isAnswered ?? false,
    skipped: question?.isSkipped ?? false,
    answerText,
    enrichedText: answerText ? (rewrites.get(text) ?? null) : null,
  };
}

/**
 * Roles of the paper. Bullet indices follow `listExperienceBullets`
 * (responsibilities then achievements, de-duplicated), the order profile
 * questions use, so each question lands on its line.
 */
export function toPaperExperience(
  experience: Experience[],
  enrichedExperience: Experience[] | undefined,
  questions: TailoringQuestion[],
): ResumePaperExperience[] {
  const questionsByBullet = indexQuestionsByBullet(questions);
  return experience.map((role, roleIndex) => {
    const rewrites = mapRewrittenBullets(role, enrichedExperience?.[roleIndex]);
    return {
      index: roleIndex,
      company: role.company ?? '',
      position: role.position ?? '',
      location: textOrNull(role.location),
      startDate: textOrNull(role.startDate),
      endDate: textOrNull(role.endDate),
      bullets: listExperienceBullets(role).map((text, bulletIndex) =>
        toBullet(
          text,
          bulletIndex,
          questionsByBullet.get(questionKey(roleIndex, bulletIndex)),
          rewrites,
        ),
      ),
    };
  });
}
