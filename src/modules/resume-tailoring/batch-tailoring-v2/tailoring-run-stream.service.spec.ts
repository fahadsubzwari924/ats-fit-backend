import { firstValueFrom, take, toArray } from 'rxjs';
import { TailoringRunStreamService } from './tailoring-run-stream.service';
import { TailoringRunEventsGateway } from './tailoring-run-events.gateway';
import { TAILORING_RUN_SSE_EVENTS } from './constants/tailoring-runs.constants';

describe('TailoringRunStreamService (J4)', () => {
  it('sends the snapshot first on every (re)connect, then held and live events of that user only', async () => {
    const gateway = new TailoringRunEventsGateway();
    let resolveSnapshot: (value: unknown) => void = () => undefined;
    const tray = {
      list: jest.fn(
        () => new Promise((resolve) => (resolveSnapshot = resolve)),
      ),
    };
    const stream = new TailoringRunStreamService(gateway, tray as never);

    const received = firstValueFrom(
      stream.streamFor('user-a').pipe(take(3), toArray()),
    );
    gateway.publish({
      userId: 'user-a',
      eventName: TAILORING_RUN_SSE_EVENTS.JOB_PROGRESS,
      data: { step: 1 },
    });
    gateway.publish({
      userId: 'user-b',
      eventName: TAILORING_RUN_SSE_EVENTS.JOB_PROGRESS,
      data: { step: 9 },
    });
    resolveSnapshot({ items: [], activeCount: 0 });
    await Promise.resolve();
    gateway.publish({
      userId: 'user-a',
      eventName: TAILORING_RUN_SSE_EVENTS.JOB_PROGRESS,
      data: { step: 2 },
    });

    const messages = await received;
    expect(messages.map((message) => message.type)).toEqual([
      TAILORING_RUN_SSE_EVENTS.SNAPSHOT,
      TAILORING_RUN_SSE_EVENTS.JOB_PROGRESS,
      TAILORING_RUN_SSE_EVENTS.JOB_PROGRESS,
    ]);
    expect(
      messages.slice(1).map((message) => JSON.parse(message.data as string)),
    ).toEqual([{ step: 1 }, { step: 2 }]);
    expect(tray.list).toHaveBeenCalledWith(
      'user-a',
      expect.objectContaining({ activeOnly: false }),
    );

    gateway.onModuleDestroy();
  });

  it('a reconnect gets a fresh snapshot (no replay needed)', async () => {
    const gateway = new TailoringRunEventsGateway();
    const tray = {
      list: jest
        .fn()
        .mockResolvedValue({ items: [{ id: 'run-1' }], activeCount: 1 }),
    };
    const stream = new TailoringRunStreamService(gateway, tray as never);
    for (let connection = 0; connection < 2; connection++) {
      const [first] = await firstValueFrom(
        stream.streamFor('user-a').pipe(take(1), toArray()),
      );
      expect(first.type).toBe(TAILORING_RUN_SSE_EVENTS.SNAPSHOT);
      expect(JSON.parse(first.data as string)).toEqual({
        items: [{ id: 'run-1' }],
        activeCount: 1,
      });
    }
    expect(tray.list).toHaveBeenCalledTimes(2);
  });
});
