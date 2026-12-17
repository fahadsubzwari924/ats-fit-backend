import type {
  Certification,
  Education,
  TailoredContent,
} from '../interfaces/resume-extracted-keywords.interface';
import type {
  DiffChangeType,
  HeadlineDiff,
} from '../interfaces/enhanced-resume-diff.interface';

const normalize = (text: string): string =>
  text.toLowerCase().replace(/\s+/g, ' ').trim();

/** "Degree, Major · Institution" as printed. */
export function describeEducation(entry: Partial<Education>): string {
  const degree = [entry.degree, entry.major].filter(Boolean).join(', ');
  return [degree, entry.institution].filter(Boolean).join(' · ');
}

/** "Name · Issuer" as printed. */
export function describeCertification(entry: Partial<Certification>): string {
  return [entry.name, entry.issuer].filter(Boolean).join(' · ');
}

/** Lines of `original` with no equal line in `optimized`, as printed. */
function removedLines<T>(
  original: T[] | undefined,
  optimized: T[] | undefined,
  describe: (entry: T) => string,
): string[] {
  const kept = new Set((optimized ?? []).map((e) => normalize(describe(e))));
  return (original ?? [])
    .map(describe)
    .filter((line) => line.trim() && !kept.has(normalize(line)));
}

export function findRemovedEducation(
  original: TailoredContent,
  optimized: TailoredContent,
): string[] {
  return removedLines(
    original.education,
    optimized.education,
    describeEducation,
  );
}

export function findRemovedCertifications(
  original: TailoredContent,
  optimized: TailoredContent,
): string[] {
  const asList = (content: TailoredContent): Certification[] =>
    Array.isArray(content.certifications) ? content.certifications : [];
  return removedLines(
    asList(original),
    asList(optimized),
    describeCertification,
  );
}

/** The headline under the name (`title`); null when neither side has one. */
export function computeHeadlineDiff(
  original: TailoredContent,
  optimized: TailoredContent,
): HeadlineDiff | null {
  const before = (original.title ?? '').trim();
  const after = (optimized.title ?? '').trim();
  if (!before && !after) return null;
  let changeType: DiffChangeType = 'modified';
  if (before === after) changeType = 'unchanged';
  else if (!before) changeType = 'added';
  else if (!after) changeType = 'removed';
  return { changeType, original: before, optimized: after };
}
