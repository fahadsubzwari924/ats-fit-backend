import { EntityManager } from 'typeorm';
import { LOCK_ACCOUNT_FOR_OWNED_WRITE_SQL } from '../constants/account-deletion.constants';

/**
 * Call inside the transaction that inserts a row the user owns into a table
 * with no FK to `users`. Returns false when the account was deleted, so a
 * background job finishing late writes nothing for it. Holding the lock
 * until commit makes a running account deletion wait for this write, and
 * the deletion then removes the row too.
 */
export async function lockAccountForOwnedWrite(
  manager: EntityManager,
  userId: string,
): Promise<boolean> {
  const rows: unknown[] = await manager.query(
    LOCK_ACCOUNT_FOR_OWNED_WRITE_SQL,
    [userId],
  );
  return rows.length > 0;
}
