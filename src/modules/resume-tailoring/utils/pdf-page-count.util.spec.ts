import { countPdfPages } from './pdf-page-count.util';

const pdf = (body: string): Buffer => Buffer.from(`%PDF-1.4\n${body}\n%%EOF`);

describe('countPdfPages', () => {
  it('counts page objects, not the page tree', () => {
    const body = [
      '1 0 obj <</Type /Pages /Kids [2 0 R 3 0 R] /Count 2>> endobj',
      '2 0 obj <</Type /Page /Parent 1 0 R>> endobj',
      '3 0 obj <</Type/Page/Parent 1 0 R>> endobj',
    ].join('\n');
    expect(countPdfPages(pdf(body))).toBe(2);
  });

  it('falls back to the page tree count', () => {
    expect(countPdfPages(pdf('<</Kids [] /Count 3 /Type /Pages>>'))).toBe(3);
  });

  it('is null when it finds neither', () => {
    expect(countPdfPages(pdf('nothing here'))).toBeNull();
  });
});
