import { RunJobChangeCountsService } from './run-job-change-counts.service';
import { GenerationChangeKind } from '../generation-detail/enums/generation-change.enum';

describe('RunJobChangeCountsService', () => {
  it('takes keywords, sections and bullets from the generation change list', async () => {
    const generationChanges = {
      countsFor: jest.fn().mockResolvedValue({
        total: 6,
        keywordsAdded: 4,
        sectionsChanged: 3,
        byKind: { [GenerationChangeKind.BULLET]: 5 },
      }),
    };
    const service = new RunJobChangeCountsService(generationChanges as never);

    await expect(service.countsFor('gen-1', 'user-a')).resolves.toEqual({
      keywordsAdded: 4,
      sectionsChanged: 3,
      bulletsChanged: 5,
    });
    expect(generationChanges.countsFor).toHaveBeenCalledWith('gen-1', 'user-a');
  });

  it('gives null instead of failing the job when counting fails', async () => {
    const service = new RunJobChangeCountsService({
      countsFor: jest.fn().mockRejectedValue(new Error('no original')),
    } as never);
    await expect(service.countsFor('gen-1', 'user-a')).resolves.toBeNull();
  });
});
