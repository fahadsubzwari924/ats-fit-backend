/**
 * Backfill pairing for `1816200000000-AddEventTypeToPaymentHistory`, run
 * against a REAL local Postgres where the migration has already been
 * applied. `up()` is idempotent, so running it again backfills only the
 * NULL rows inserted here and leaves set values alone.
 */
import { DataSource } from 'typeorm';
import { randomUUID } from 'crypto';
import { AddEventTypeToPaymentHistory1816200000000 } from '../../../database/migrations/1816200000000-AddEventTypeToPaymentHistory';

describe('AddEventTypeToPaymentHistory backfill (integration, live Postgres)', () => {
  let dataSource: DataSource;
  let userId: string;

  const insertRow = async (
    key: string,
    payload: unknown,
    eventType: string | null = null,
  ) => {
    await dataSource.query(
      `INSERT INTO payment_history (payment_gateway_transaction_id, amount, currency,
         status, payment_type, user_id, payment_gateway_response, event_type)
       VALUES ($1, 0, 'USD', 'pending', 'one_time', $2, $3::jsonb, $4)`,
      [key, userId, JSON.stringify(payload), eventType],
    );
  };

  const eventTypeOf = async (key: string): Promise<string | null> => {
    const [row] = await dataSource.query(
      'SELECT event_type FROM payment_history WHERE payment_gateway_transaction_id = $1',
      [key],
    );
    return row.event_type;
  };

  beforeAll(async () => {
    dataSource = new DataSource({
      type: 'postgres',
      host: 'localhost',
      port: 5433,
      username: 'postgres',
      password: 'Jumpshare__1',
      database: 'ats_fit',
    });
    await dataSource.initialize();
    const [user] = await dataSource.query(
      `INSERT INTO users (full_name, email, password) VALUES ('Backfill', $1, 'x') RETURNING id`,
      [`backfill-${randomUUID()}@example.com`],
    );
    userId = user.id;
  });

  afterAll(async () => {
    await dataSource.query('DELETE FROM payment_history WHERE user_id = $1', [
      userId,
    ]);
    await dataSource.query('DELETE FROM users WHERE id = $1', [userId]);
    await dataSource.destroy();
  });

  it('pairs each stored payload shape with its event name', async () => {
    const tag = randomUUID();
    await insertRow(`creem-${tag}`, {
      id: 'evt_1',
      eventType: 'subscription.paid',
      object: {},
    });
    await insertRow(`ls-${tag}`, {
      meta: { event_name: 'subscription_payment_success' },
      data: {},
    });
    await insertRow(`empty-${tag}`, {});
    await insertRow(`blank-${tag}`, { eventType: '' });
    await insertRow(`set-${tag}`, { eventType: 'refund.created' }, 'kept');

    const runner = dataSource.createQueryRunner();
    await new AddEventTypeToPaymentHistory1816200000000().up(runner);
    await runner.release();

    expect(await eventTypeOf(`creem-${tag}`)).toBe('subscription.paid');
    expect(await eventTypeOf(`ls-${tag}`)).toBe('subscription_payment_success');
    expect(await eventTypeOf(`empty-${tag}`)).toBeNull();
    expect(await eventTypeOf(`blank-${tag}`)).toBeNull();
    expect(await eventTypeOf(`set-${tag}`)).toBe('kept');
  });
});
