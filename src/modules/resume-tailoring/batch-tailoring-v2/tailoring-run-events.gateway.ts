import { Injectable, Logger, OnModuleDestroy } from '@nestjs/common';
import { Observable, Subject, filter } from 'rxjs';
import type { TailoringRunEventEnvelope } from './interfaces/tailoring-run-event.interface';

/**
 * In-process pub-sub for the per-user runs stream (J4). The batch v2
 * per-batch gateway keeps its own event shapes; this one carries the
 * tailoring-run shapes (named stages, timings) for every run of a user.
 *
 * Single instance only: an event reaches streams opened on the same process
 * as the worker that published it. Fine while the API runs as one instance
 * (Railway today). With more instances, publish through Redis pub/sub (Bull
 * already has a Redis); snapshots stay correct either way, as they're read
 * from the database.
 */
@Injectable()
export class TailoringRunEventsGateway implements OnModuleDestroy {
  private readonly logger = new Logger(TailoringRunEventsGateway.name);
  private readonly stream$ = new Subject<TailoringRunEventEnvelope>();

  publish(envelope: TailoringRunEventEnvelope): void {
    this.logger.debug(
      `[user ${envelope.userId}] publish ${envelope.eventName}`,
    );
    this.stream$.next(envelope);
  }

  forUser(userId: string): Observable<TailoringRunEventEnvelope> {
    return this.stream$
      .asObservable()
      .pipe(filter((envelope) => envelope.userId === userId));
  }

  onModuleDestroy(): void {
    this.stream$.complete();
  }
}
