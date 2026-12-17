import { ConfigService } from '@nestjs/config';
import { Job, Queue } from 'bull';
import { Repository } from 'typeorm';
import { BrevoService } from '../../../shared/modules/external/services/brevo.service';
import { BetaInviteEmailProcessor } from '../jobs/beta-invite-email.processor';
import { BetaRedeemedEmailProcessor } from '../jobs/beta-redeemed-email.processor';
import { BetaExpirySweepProcessor } from '../jobs/beta-expiry-sweep.processor';
import { BetaInvite } from '../../../database/entities/beta-invite.entity';
import { User } from '../../../database/entities/user.entity';

/** O1: beta emails greet nameless users as "there", never "null" or the email. */
describe('beta-access emails – greeting name', () => {
  let sendTransactionalEmail: jest.Mock;
  let brevo: BrevoService;
  const config = { get: jest.fn(() => 7) } as unknown as ConfigService;

  beforeEach(() => {
    sendTransactionalEmail = jest.fn().mockResolvedValue({ messageId: 'm' });
    brevo = { sendTransactionalEmail } as unknown as BrevoService;
  });

  const jobOf = <T>(data: T): Job<T> => ({ id: 'j1', data }) as Job<T>;
  const sent = () => sendTransactionalEmail.mock.calls[0][0];
  const sweep = () =>
    new BetaExpirySweepProcessor(
      {} as Queue,
      {} as Repository<BetaInvite>,
      {} as Repository<User>,
      brevo,
      config,
    );

  it.each([null, undefined, '  '])(
    'invite email greets %p as "there"',
    async (name) => {
      await new BetaInviteEmailProcessor(brevo, config).handleBetaInviteEmail(
        jobOf({
          inviteId: 'i1',
          email: 'a@x.com',
          name,
          code: 'C',
          expiresAt: new Date(),
        }),
      );
      expect(sent().params.name).toBe('there');
      expect(sent().to).toEqual([{ email: 'a@x.com', name: undefined }]);
    },
  );

  it('redeemed email keeps a real name', async () => {
    await new BetaRedeemedEmailProcessor(brevo, config).handleBetaRedeemedEmail(
      jobOf({
        userId: 'u1',
        email: 'a@x.com',
        name: ' Sara ',
        betaAccessUntil: new Date(),
      }),
    );
    expect(sent().params.name).toBe('Sara');
  });

  it('expiring-soon, ended and follow-up emails greet a null name as "there"', async () => {
    const processor = sweep();
    const base = { userId: 'u1', email: 'a@x.com', name: null };
    await processor.handleBetaExpiringSoonEmail(
      jobOf({ ...base, daysRemaining: 3, betaAccessUntil: new Date() }),
    );
    await processor.handleBetaEndedOfferEmail(jobOf(base));
    await processor.handleBetaPostExpiryFollowupEmail(jobOf(base));

    const names = sendTransactionalEmail.mock.calls.map(
      ([payload]) => payload.params.name,
    );
    expect(names).toEqual(['there', 'there', 'there']);
  });
});
