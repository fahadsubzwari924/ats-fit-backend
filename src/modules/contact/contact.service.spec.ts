import { ConfigService } from '@nestjs/config';
import { BrevoService } from '../../shared/modules/external/services/brevo.service';
import { TooManyRequestsException } from '../../shared/exceptions/custom-http-exceptions';
import { MAX_SUBMISSIONS_PER_EMAIL } from './constants/contact-throttle.constants';
import { ContactThrottleService } from './contact-throttle.service';
import { ContactService } from './contact.service';

const OWNER_EMAIL = 'owner@example.com';
const CLIENT_IP = '1.1.1.1';
const message = {
  name: 'Jane',
  email: 'jane@example.com',
  subject: "It isn't working",
  message: 'The upload button does nothing.',
};

describe('ContactService', () => {
  let sendRawEmail: jest.Mock;
  let service: ContactService;

  beforeEach(() => {
    sendRawEmail = jest.fn().mockResolvedValue({ messageId: '1' });
    service = new ContactService(
      { sendRawEmail } as unknown as BrevoService,
      { get: () => OWNER_EMAIL } as unknown as ConfigService,
      new ContactThrottleService(),
    );
  });

  const emailTo = (address: string) =>
    sendRawEmail.mock.calls
      .map(
        ([email]) => email as { to: { email: string }[]; htmlContent: string },
      )
      .find(({ to }) => to[0].email === address);

  it('emails the owner and confirms to the visitor', async () => {
    await service.submit(message, CLIENT_IP);

    expect(emailTo(OWNER_EMAIL)).toBeDefined();
    expect(emailTo(message.email)).toBeDefined();
  });

  it('promises what the contact page promises', async () => {
    await service.submit(message, CLIENT_IP);

    const confirmation = emailTo(message.email)?.htmlContent;
    expect(confirmation).toContain('within 2 business days');
    expect(confirmation).toContain('https://tairly.com/#questions');
    expect(confirmation).not.toContain('team');
  });

  it('succeeds when only the confirmation fails', async () => {
    sendRawEmail
      .mockResolvedValueOnce({ messageId: '1' })
      .mockRejectedValueOnce(new Error('Brevo is down'));

    await expect(service.submit(message, CLIENT_IP)).resolves.toBeUndefined();
  });

  it('fails, and confirms nothing, when the owner email fails', async () => {
    sendRawEmail.mockRejectedValueOnce(new Error('Brevo is down'));

    await expect(service.submit(message, CLIENT_IP)).rejects.toThrow();
    expect(sendRawEmail).toHaveBeenCalledTimes(1);
  });

  it('sends nothing over the limit', async () => {
    for (let i = 0; i < MAX_SUBMISSIONS_PER_EMAIL; i++) {
      await service.submit(message, CLIENT_IP);
    }
    sendRawEmail.mockClear();

    await expect(service.submit(message, CLIENT_IP)).rejects.toThrow(
      TooManyRequestsException,
    );
    expect(sendRawEmail).not.toHaveBeenCalled();
  });
});
