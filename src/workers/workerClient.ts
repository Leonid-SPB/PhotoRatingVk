import type { TimerAdapter } from '../api/rateLimiter';
import type { WorkerInboundMessage, WorkerOutboundMessage } from './protocol';

/**
 * Main-thread bridge to `background.worker.ts`:
 * Supplies an unthrottled `TimerAdapter` for `RateLimiter` and `ReliableVkApiClient`
 * so long rating scans keep full 3 req/sec throughput in hidden desktop tabs
 * without global HackTimer monkey-patching. Falls back cleanly to `globalThis.setTimeout`.
 */
export class BackgroundWorkerClient {
  private worker: Worker | null = null;
  private nextTimerId = 1;
  private readonly timerCallbacks = new Map<number, () => void>();

  constructor(workerFactory?: () => Worker) {
    if (workerFactory) {
      this.attachWorker(workerFactory());
    } else if (typeof Worker !== 'undefined') {
      try {
        const w = new Worker(new URL('./background.worker.ts', import.meta.url), {
          type: 'module',
        });
        this.attachWorker(w);
      } catch {
        this.worker = null;
      }
    }
  }

  get hasWorker(): boolean {
    return this.worker !== null;
  }

  private attachWorker(worker: Worker): void {
    this.worker = worker;
    worker.onmessage = (event: MessageEvent<WorkerOutboundMessage>) => {
      const msg = event.data;
      if (msg.type === 'TIMER_FIRED') {
        const cb = this.timerCallbacks.get(msg.id);
        if (cb) {
          this.timerCallbacks.delete(msg.id);
          cb();
        }
      }
    };
    worker.onerror = () => {
      // Flush pending callbacks to main-thread fallback if worker terminates unexpectedly
      const pending = Array.from(this.timerCallbacks.values());
      this.timerCallbacks.clear();
      this.worker = null;
      for (const cb of pending) {
        globalThis.setTimeout(cb, 0);
      }
    };
  }

  private post(msg: WorkerInboundMessage): void {
    this.worker?.postMessage(msg);
  }

  createTimerAdapter(): TimerAdapter {
    return {
      setTimeout: (cb: () => void, delayMs: number): number => {
        if (!this.worker) {
          return globalThis.setTimeout(cb, delayMs) as unknown as number;
        }
        const id = this.nextTimerId++;
        this.timerCallbacks.set(id, cb);
        this.post({ type: 'SET_TIMER', id, delayMs });
        return id;
      },
      clearTimeout: (id: number): void => {
        if (!this.worker) {
          globalThis.clearTimeout(id);
          return;
        }
        if (this.timerCallbacks.delete(id)) {
          this.post({ type: 'CLEAR_TIMER', id });
        }
      },
      now: () => Date.now(),
    };
  }

  dispose(): void {
    this.worker?.terminate();
    this.worker = null;
    this.timerCallbacks.clear();
  }
}
