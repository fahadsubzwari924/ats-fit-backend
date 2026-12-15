import {
  CORS_ORIGIN_PATTERN,
  DEFAULT_CORS_ORIGIN,
  parseCorsOrigins,
} from './cors-origins';

describe('parseCorsOrigins', () => {
  it('falls back to the local frontend', () => {
    expect(parseCorsOrigins(undefined)).toEqual([DEFAULT_CORS_ORIGIN]);
  });

  it('reads one origin', () => {
    expect(parseCorsOrigins('https://app.tairly.com')).toEqual([
      'https://app.tairly.com',
    ]);
  });

  it('reads several origins, with or without spaces', () => {
    expect(
      parseCorsOrigins('https://app.tairly.com, https://tairly.com'),
    ).toEqual(['https://app.tairly.com', 'https://tairly.com']);
  });
});

describe('CORS_ORIGIN_PATTERN', () => {
  it.each([
    'http://localhost:4200',
    'https://app.tairly.com',
    'https://app.tairly.com,https://tairly.com',
    'https://app.tairly.com, https://tairly.com',
  ])('accepts %s', (corsOrigin) => {
    expect(corsOrigin).toMatch(CORS_ORIGIN_PATTERN);
  });

  it.each([
    '*',
    'https://*.tairly.com',
    'app.tairly.com',
    'https://tairly.com/',
    'https://app.tairly.com,',
  ])('rejects %s', (corsOrigin) => {
    expect(corsOrigin).not.toMatch(CORS_ORIGIN_PATTERN);
  });
});
