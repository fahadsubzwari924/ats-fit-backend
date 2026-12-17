/**
 * S7 / TODO 7: `POST /subscriptions/customer-portal`.
 *
 * Runs the real chain PaymentService → CreemPaymentGateway → CreemService →
 * Creem SDK, with `fetch` stubbed, so no request leaves the machine. The
 * repository is mocked; `customer-portal.query.spec.ts` covers the query on
 * Postgres.
 */
import { ConfigService } from '@nestjs/config';
import { Logger } from '@nestjs/common';
import { Repository } from 'typeorm';
import { UserSubscription } from '../../../database/entities/user-subscription.entity';
import { PaymentService } from '../../../shared/services/payment.service';
import { CreemPaymentGateway } from '../externals/gateways/creem-payment.gateway';
import { CreemService } from '../externals/services/creem.service';
import { CustomerPortalService } from '../services/customer-portal.service';
import { CustomerPortalController } from '../controllers/customer-portal.controller';
import { ERROR_CODES } from '../../../shared/constants/error-codes';
import {
  ConflictException,
  InternalServerErrorException,
} from '../../../shared/exceptions/custom-http-exceptions';
import { RequestWithUserContext } from '../../../shared/interfaces/request-user.interface';

const userId = '11111111-1111-4111-8111-111111111111';
const portalUrl = 'https://creem.io/my-orders/login/portal-token-123';
const testKey = 'creem_test_unit_key';

function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'content-type': 'application/json' },
  });
}

describe('CustomerPortalService (S7)', () => {
  let findOne: jest.Mock;
  let fetchSpy: jest.SpyInstance;
  let controller: CustomerPortalController;
  const request = { userContext: { userId } } as RequestWithUserContext;

  beforeEach(() => {
    findOne = jest.fn();
    fetchSpy = jest
      .spyOn(globalThis, 'fetch')
      .mockResolvedValue(
        jsonResponse(200, { customer_portal_link: portalUrl }),
      );
    const config = {
      get: (key: string) => (key === 'CREEM_API_KEY' ? testKey : undefined),
    } as ConfigService;
    const gateway = new CreemPaymentGateway(new CreemService(config), config);
    const service = new CustomerPortalService(
      { findOne } as unknown as Repository<UserSubscription>,
      new PaymentService(gateway),
    );
    controller = new CustomerPortalController(service);
  });

  afterEach(() => jest.restoreAllMocks());

  it("returns { url } for the user's newest Creem customer id", async () => {
    findOne.mockResolvedValue({
      id: 'sub-1',
      payment_gateway_customer_id: 'cust_abc',
    });

    await expect(controller.createCustomerPortalLink(request)).resolves.toEqual(
      { url: portalUrl },
    );

    expect(findOne.mock.calls[0][0]).toMatchObject({
      where: { user_id: userId },
      order: { created_at: 'DESC' },
    });
    const sent = fetchSpy.mock.calls[0][0] as Request;
    expect(sent.method).toBe('POST');
    expect(sent.url).toBe('https://test-api.creem.io/v1/customers/billing');
    await expect(sent.json()).resolves.toEqual({ customer_id: 'cust_abc' });
  });

  it('no subscription with a Creem customer id → 409 NO_PAYMENT_ACCOUNT, no Creem call', async () => {
    findOne.mockResolvedValue(null);

    const error = await controller
      .createCustomerPortalLink(request)
      .catch((thrown: unknown) => thrown);

    expect(error).toBeInstanceOf(ConflictException);
    expect((error as ConflictException).getResponse()).toMatchObject({
      errorCode: ERROR_CODES.NO_PAYMENT_ACCOUNT,
    });
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('a Creem failure → 500 (no Creem detail leaks)', async () => {
    findOne.mockResolvedValue({
      id: 'sub-1',
      payment_gateway_customer_id: 'cust_abc',
    });
    fetchSpy.mockResolvedValue(
      jsonResponse(404, { message: 'Customer not found' }),
    );

    await expect(controller.createCustomerPortalLink(request)).rejects.toThrow(
      InternalServerErrorException,
    );
  });

  it('never logs the portal link or the API key', async () => {
    const logged: string[] = [];
    for (const level of ['log', 'warn', 'error', 'debug'] as const) {
      jest
        .spyOn(Logger.prototype, level)
        .mockImplementation((...args: unknown[]) => {
          logged.push(JSON.stringify(args));
        });
    }
    findOne.mockResolvedValue({
      id: 'sub-1',
      payment_gateway_customer_id: 'cust_abc',
    });

    await controller.createCustomerPortalLink(request);

    const output = logged.join('\n');
    expect(output).not.toContain(portalUrl);
    expect(output).not.toContain('portal-token-123');
    expect(output).not.toContain(testKey);
  });
});
