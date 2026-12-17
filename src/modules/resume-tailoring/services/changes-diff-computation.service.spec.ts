import { ChangesDiffComputationService } from './changes-diff-computation.service';
import { KeywordMatchScoringService } from './keyword-match-scoring.service';
import {
  experience,
  tailoredContent,
} from '../../../test-support/tailored-content-fixtures';

const keywords = { mandatorySkills: ['Kafka'], primaryKeywords: [] };

describe('ChangesDiffComputationService removed lines (TODO 17)', () => {
  const service = new ChangesDiffComputationService(
    {} as KeywordMatchScoringService,
  );

  it('lists an original bullet that matched nothing as removed', () => {
    const original = tailoredContent({
      experience: [
        experience({
          responsibilities: [
            'Built payment APIs in Node.js for merchants',
            'Organised the office summer party',
          ],
        }),
      ],
    });
    const optimized = tailoredContent({
      experience: [
        experience({
          responsibilities: [
            'Built payment APIs in Node.js and Kafka for merchants',
          ],
        }),
      ],
    });

    const [role] = service.computeDiff(
      original,
      optimized,
      keywords,
    ).experience;

    expect(role.bulletChanges).toEqual([
      expect.objectContaining({
        changeType: 'modified',
        originalIndex: 0,
        addedKeywords: ['Kafka'],
      }),
      expect.objectContaining({
        changeType: 'removed',
        original: 'Organised the office summer party',
        optimized: '',
        originalIndex: 1,
      }),
    ]);
  });

  it('compares achievements too, in the profile-question order', () => {
    const original = tailoredContent({
      experience: [
        experience({
          responsibilities: ['Ran the on-call rota'],
          achievements: ['Cut latency by 40% across the API'],
        }),
      ],
    });
    const optimized = tailoredContent({
      experience: [
        experience({
          responsibilities: ['Ran the on-call rota', 'Cut API latency by 40%'],
        }),
      ],
    });

    const [role] = service.computeDiff(
      original,
      optimized,
      keywords,
    ).experience;

    expect(role.bulletChanges.map((b) => b.changeType)).toEqual([
      'unchanged',
      'modified',
    ]);
    expect(role.bulletChanges[1].originalIndex).toBe(1);
  });

  it('lists a dropped role with every line removed', () => {
    const original = tailoredContent({
      experience: [
        experience(),
        experience({ company: 'Old Co', responsibilities: ['Wrote COBOL'] }),
      ],
    });
    const optimized = tailoredContent({ experience: [experience()] });

    const diff = service.computeDiff(original, optimized, keywords);

    expect(diff.experience[1]).toMatchObject({
      company: 'Old Co',
      changeType: 'removed',
      bulletChanges: [{ changeType: 'removed', original: 'Wrote COBOL' }],
    });
  });

  it('compares the headline, education and certificates', () => {
    const original = tailoredContent({
      title: 'Engineer',
      education: [
        {
          institution: 'MIT',
          degree: 'BSc',
          major: 'CS',
          startDate: '',
          endDate: '',
        },
      ],
      certifications: [{ name: 'AWS SA', issuer: 'Amazon', date: '' }],
    });
    const optimized = tailoredContent({ title: 'Senior Backend Engineer' });

    const diff = service.computeDiff(original, optimized, keywords);

    expect(diff.headline).toEqual({
      changeType: 'modified',
      original: 'Engineer',
      optimized: 'Senior Backend Engineer',
    });
    expect(diff.removedEducation).toEqual(['BSc, CS · MIT']);
    expect(diff.removedCertifications).toEqual(['AWS SA · Amazon']);
    expect(diff.sectionsChanged).toBe(3);
  });
});
