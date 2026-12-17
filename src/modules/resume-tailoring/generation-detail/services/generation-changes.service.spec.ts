import {
  OWNER,
  changeServicesWith,
  detailServiceWith,
  generation,
} from '../../../../test-support/generation-detail-fixtures';

describe('GenerationChangesService: one set of numbers (KB 2)', () => {
  it('header counts, diff endpoint and detail agree', async () => {
    const rows = [generation()];
    const { changes } = changeServicesWith(rows);

    const headerCounts = await changes.countsFor('gen-1', OWNER);
    const diff = await changes.diffFor('gen-1', OWNER);
    const detail = await detailServiceWith(rows).getDetail('gen-1', OWNER);

    expect(headerCounts).toEqual(detail.counts);
    expect(diff?.counts).toEqual(detail.counts);
    expect(diff?.totalChanges).toBe(detail.changes.length);
    expect(diff?.sectionsChanged).toBe(detail.counts.sectionsChanged);
    expect(diff?.keywordAnalysis.newlyAdded).toEqual(
      detail.keywordCoverage.added,
    );
  });

  it('the diff endpoint lists the removed bullet too', async () => {
    const diff = await changeServicesWith([generation()]).changes.diffFor(
      'gen-1',
      OWNER,
    );
    expect(
      diff?.experience[0].bulletChanges.map((bullet) => bullet.changeType),
    ).toEqual(['modified', 'modified', 'removed']);
  });

  it('nothing to compare: no diff (the endpoint falls back to the saved one)', async () => {
    const diff = await changeServicesWith([
      generation({ original_content: '', candidate_content: null }),
    ]).changes.diffFor('gen-1', OWNER);
    expect(diff).toBeNull();
  });
});
