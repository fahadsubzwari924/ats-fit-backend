/** A page object: "/Type /Page" but not "/Type /Pages". */
const PAGE_OBJECT = /\/Type\s*\/Page(?![A-Za-z])/g;
const PAGE_TREE_COUNT = /\/Count\s+(\d+)/g;

/**
 * Pages in a PDF without parsing it: counts page objects (Chrome writes them
 * uncompressed), else the largest page-tree /Count. Null when neither is found.
 */
export function countPdfPages(pdf: Buffer): number | null {
  const text = pdf.toString('latin1');
  const pageObjects = text.match(PAGE_OBJECT)?.length ?? 0;
  if (pageObjects > 0) return pageObjects;
  const treeCounts = [...text.matchAll(PAGE_TREE_COUNT)].map((match) =>
    Number(match[1]),
  );
  return treeCounts.length > 0 ? Math.max(...treeCounts) : null;
}
