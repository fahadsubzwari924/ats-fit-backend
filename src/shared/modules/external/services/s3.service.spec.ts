import { ConfigService } from '@nestjs/config';
import { S3Service } from './s3.service';
import { CircuitBreakerService } from '../../../services/circuit-breaker.service';

/** Presigning is a local computation: no AWS call is made here. */
describe('S3Service.getSignedUrl', () => {
  const config: Record<string, string> = {
    AWS_BUCKET_REGION: 'us-east-1',
    AWS_ACCESS_KEY_ID: 'AKIATESTTESTTESTTEST',
    AWS_SECRET_ACCESS_KEY: 'test-secret',
  };
  const configService = {
    get: (key: string) => config[key],
  } as unknown as ConfigService;
  const service = new S3Service(
    configService,
    {} as unknown as CircuitBreakerService,
  );

  it('signs a short-lived GET with the requested Content-Disposition', async () => {
    const disposition = `attachment; filename="cv.pdf"; filename*=UTF-8''cv.pdf`;
    const url = new URL(
      await service.getSignedUrl({
        bucketName: 'resumes-bucket',
        key: 'user-1/cv.pdf',
        expiresIn: 300,
        responseContentDisposition: disposition,
      }),
    );

    expect(url.hostname).toBe('resumes-bucket.s3.us-east-1.amazonaws.com');
    expect(url.pathname).toBe('/user-1/cv.pdf');
    expect(url.searchParams.get('X-Amz-Expires')).toBe('300');
    expect(url.searchParams.get('response-content-disposition')).toBe(
      disposition,
    );
    expect(url.searchParams.get('X-Amz-Signature')).toBeTruthy();
  });

  it('leaves the disposition out when none is asked for', async () => {
    const url = new URL(
      await service.getSignedUrl({ bucketName: 'b', key: 'k' }),
    );
    expect(url.searchParams.has('response-content-disposition')).toBe(false);
  });
});
