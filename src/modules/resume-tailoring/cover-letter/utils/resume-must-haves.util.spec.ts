import { mustHavesInResume } from './resume-must-haves.util';

const coverage = {
  targetKeywords: ['Node.js', 'TypeScript', 'Kubernetes', 'payments', 'Go'],
  originalMatches: ['Node.js'],
  newlyAdded: ['TypeScript', 'payments'],
  stillMissing: ['Kubernetes', 'Go'],
  coverageOriginal: 20,
  coverageOptimized: 60,
};

describe('mustHavesInResume', () => {
  it('lists matched or added must-haves, never ones still missing', () => {
    expect(
      mustHavesInResume(
        coverage,
        ['Node.js', 'TypeScript', 'Kubernetes', 'Go'],
        [],
      ),
    ).toEqual(['Node.js', 'TypeScript']);
  });

  it('adds fit must-haves found in the profile, skipping absent and repeated ones', () => {
    expect(
      mustHavesInResume(
        coverage,
        ['Node.js'],
        [
          { name: 'Node.js (Express)', presentInProfile: true },
          { name: 'PostgreSQL', presentInProfile: true },
          { name: 'Kubernetes', presentInProfile: false },
        ],
      ),
    ).toEqual(['Node.js', 'PostgreSQL']);
  });

  it('works without J5 coverage (no original to compare with)', () => {
    expect(
      mustHavesInResume(null, ['Go'], [{ name: 'Go', presentInProfile: true }]),
    ).toEqual(['Go']);
  });
});
