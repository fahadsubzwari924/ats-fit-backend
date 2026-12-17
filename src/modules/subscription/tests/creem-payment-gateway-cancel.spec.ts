import { ConfigService } from '@nestjs/config';
import { CreemPaymentGateway } from '../externals/gateways/creem-payment.gateway';
import { CreemService } from '../externals/services/creem.service';

describe('CreemPaymentGateway.cancelSubscription mode', () => {
  let creemService: { cancelSubscription: jest.Mock };
  let gateway: CreemPaymentGateway;

  beforeEach(() => {
    creemService = {
      cancelSubscription: jest
        .fn()
        .mockResolvedValue({ status: 'canceled', canceledAt: null }),
    };
    gateway = new CreemPaymentGateway(
      creemService as unknown as CreemService,
      {} as ConfigService,
    );
  });

  it("a user's cancel stays scheduled (access until period end)", async () => {
    await gateway.cancelSubscription({ subscriptionId: 'sub_1' });

    expect(creemService.cancelSubscription).toHaveBeenCalledWith(
      'sub_1',
      'scheduled',
    );
  });

  it('cancelAtPeriodEnd: false (dispute) cancels immediately', async () => {
    await gateway.cancelSubscription({
      subscriptionId: 'sub_1',
      cancelAtPeriodEnd: false,
    });

    expect(creemService.cancelSubscription).toHaveBeenCalledWith(
      'sub_1',
      'immediate',
    );
  });
});
