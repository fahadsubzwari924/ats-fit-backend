import type { BulletDiff } from '../../interfaces/enhanced-resume-diff.interface';
import { listNumbersInText } from '../../utils/rewrite-number-check.util';
import {
  questionLabel,
  questionLineKey,
} from '../constants/generation-change.constants';
import { GenerationChangeSource } from '../enums/generation-change.enum';
import type { AnsweredQuestion } from '../interfaces/generation-change-set.interface';
import type { GenerationChangeSourceDetail } from '../interfaces/generation-change.interface';
import type { ChangeSourceResolution } from '../interfaces/change-source-resolution.interface';
import { newNumbersIn } from './change-text.util';

const REWORDED: ChangeSourceResolution = {
  source: GenerationChangeSource.REWORDED,
};

/**
 * `answer` when the original line has an answered profile question at the
 * same position (role, bullet) and the new text adds a number from that
 * answer; otherwise `reworded` (spec J5).
 */
export function resolveBulletSource(
  roleIndex: number,
  employer: string,
  bullet: BulletDiff,
  answeredQuestions: Map<string, AnsweredQuestion>,
): ChangeSourceResolution {
  if (bullet.changeType !== 'modified' || bullet.originalIndex === undefined) {
    return REWORDED;
  }
  const question = answeredQuestions.get(
    questionLineKey(roleIndex, bullet.originalIndex),
  );
  if (!question) return REWORDED;

  const answerNumbers = new Set(listNumbersInText(question.answer));
  const usesAnswer = newNumbersIn(bullet.original, bullet.optimized).some(
    (number) => answerNumbers.has(number),
  );
  if (!usesAnswer) return REWORDED;

  const sourceDetail: GenerationChangeSourceDetail = {
    questionId: question.id,
    employer,
    label: questionLabel(question.orderIndex),
  };
  return { source: GenerationChangeSource.ANSWER, sourceDetail };
}
