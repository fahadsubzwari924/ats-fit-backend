import { isSsePath } from './sse-paths.constants';

describe('isSsePath', () => {
  it.each([
    '/api/v1/resume-tailoring/batch/v2/abc/events',
    '/api/v1/resume-tailoring/runs/events?access_token=t',
  ])('accepts the SSE route %s', (url) => {
    expect(isSsePath(url)).toBe(true);
  });

  it.each([
    '/api/v1/resume-tailoring/runs',
    '/api/v1/resume-tailoring/runs/abc',
    '/api/v1/users/me?access_token=t',
  ])('refuses %s', (url) => {
    expect(isSsePath(url)).toBe(false);
  });
});
