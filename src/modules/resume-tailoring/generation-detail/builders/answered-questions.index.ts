import type { TailoringQuestion } from '../../../../database/entities/tailoring-session.entity';
import { questionLineKey } from '../constants/generation-change.constants';
import type { AnsweredQuestion } from '../interfaces/generation-change-set.interface';

/** Answered profile questions (non-empty answer) by "role:bullet"; first wins. */
export function indexAnsweredQuestions(
  questions: TailoringQuestion[],
): Map<string, AnsweredQuestion> {
  const byLine = new Map<string, AnsweredQuestion>();
  for (const question of questions) {
    const answer = question.userResponse?.trim();
    if (!question.isAnswered || !answer) continue;
    const key = questionLineKey(
      question.workExperienceIndex,
      question.bulletPointIndex,
    );
    if (byLine.has(key)) continue;
    byLine.set(key, {
      id: question.id,
      orderIndex: question.orderIndex,
      answer,
    });
  }
  return byLine;
}
