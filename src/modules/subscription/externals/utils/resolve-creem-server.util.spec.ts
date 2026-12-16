import { resolveCreemServer } from './resolve-creem-server.util';

describe('resolveCreemServer', () => {
  it('sends a test key to the test host', () => {
    expect(resolveCreemServer('creem_test_abc')).toBe('test');
  });

  it('ignores surrounding whitespace', () => {
    expect(resolveCreemServer('  creem_test_abc\n')).toBe('test');
  });

  it('sends a live key to the live host', () => {
    expect(resolveCreemServer('creem_abc')).toBe('prod');
  });
});
