import { buildAttachmentDisposition } from './content-disposition.util';

describe('buildAttachmentDisposition', () => {
  it('keeps a plain ASCII name in both parameters', () => {
    expect(buildAttachmentDisposition('Jane Doe CV.pdf')).toBe(
      `attachment; filename="Jane Doe CV.pdf"; filename*=UTF-8''Jane%20Doe%20CV.pdf`,
    );
  });

  it('encodes a non-ASCII name with RFC 5987 and falls back to ASCII', () => {
    expect(buildAttachmentDisposition('Résumé – Zoë.pdf')).toBe(
      `attachment; filename="R_sum_ _ Zo_.pdf"; filename*=UTF-8''R%C3%A9sum%C3%A9%20%E2%80%93%20Zo%C3%AB.pdf`,
    );
  });

  it('cannot be used to inject header parameters or paths', () => {
    const disposition = buildAttachmentDisposition(
      'a"; filename="evil.exe\r\nX-Injected: 1/../b\\c.pdf',
    );
    expect(disposition).not.toMatch(/[\r\n]/);
    expect(disposition).toContain(
      `filename="a_; filename=_evil.exe__X-Injected: 1_.._b_c.pdf"`,
    );
    expect(disposition).toContain(
      `filename*=UTF-8''a%22%3B%20filename%3D%22evil.exe__X-Injected%3A%201_.._b_c.pdf`,
    );
  });

  it("encodes RFC 5987 reserved characters ' ( ) *", () => {
    expect(buildAttachmentDisposition("O'Neil (v2)*.pdf")).toContain(
      `filename*=UTF-8''O%27Neil%20%28v2%29%2A.pdf`,
    );
  });

  it('uses a fallback name when nothing is left', () => {
    expect(buildAttachmentDisposition('  ')).toBe(
      `attachment; filename="resume"; filename*=UTF-8''resume`,
    );
  });
});
