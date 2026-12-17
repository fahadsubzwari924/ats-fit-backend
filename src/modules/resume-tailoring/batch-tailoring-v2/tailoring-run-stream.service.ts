import { Injectable, MessageEvent } from '@nestjs/common';
import { Observable, interval } from 'rxjs';
import { TailoringRunEventsGateway } from './tailoring-run-events.gateway';
import { TailoringRunTrayService } from './tailoring-run-tray.service';
import { BATCH_V2_HEARTBEAT_MS } from './constants/batch-tailoring-v2.constants';
import { TAILORING_RUN_SSE_EVENTS } from './constants/tailoring-runs.constants';
import { trayWindowMs } from './utils/tray-window.util';

/**
 * One SSE stream per user for all their runs (J4). Sends the tray list as
 * `snapshot` first (so a reconnect needs no replay), then every run/job
 * event of that user, and a heartbeat. Events that arrive while the
 * snapshot is being read are held and sent right after it. The stream stays
 * open until the client closes it.
 */
@Injectable()
export class TailoringRunStreamService {
  constructor(
    private readonly runEvents: TailoringRunEventsGateway,
    private readonly tray: TailoringRunTrayService,
  ) {}

  streamFor(userId: string): Observable<MessageEvent> {
    return new Observable<MessageEvent>((subscriber) => {
      const heldEvents: MessageEvent[] = [];
      let isSnapshotSent = false;

      const live = this.runEvents.forUser(userId).subscribe((envelope) => {
        const message: MessageEvent = {
          type: envelope.eventName,
          data: JSON.stringify(envelope.data),
        };
        if (isSnapshotSent) subscriber.next(message);
        else heldEvents.push(message);
      });
      const heartbeat = interval(BATCH_V2_HEARTBEAT_MS).subscribe(() =>
        subscriber.next({
          type: TAILORING_RUN_SSE_EVENTS.HEARTBEAT,
          data: JSON.stringify({ ts: Date.now() }),
        }),
      );

      this.tray
        .list(userId, { activeOnly: false, sinceMs: trayWindowMs() })
        .then((snapshot) => {
          subscriber.next({
            type: TAILORING_RUN_SSE_EVENTS.SNAPSHOT,
            data: JSON.stringify(snapshot),
          });
          isSnapshotSent = true;
          heldEvents.splice(0).forEach((message) => subscriber.next(message));
        })
        .catch((snapshotError: unknown) => subscriber.error(snapshotError));

      return () => {
        live.unsubscribe();
        heartbeat.unsubscribe();
      };
    });
  }
}
