import { describe, expect, it, vi } from 'vitest';
import { RateLimiter, type TimerAdapter } from './rateLimiter';

function createFakeTimer() {
  let now = 1000;
  let nextId = 1;
  const tasks = new Map<number, { at: number; cb: () => void }>();

  const timer: TimerAdapter = {
    now: () => now,
    setTimeout(cb, delayMs) {
      const id = nextId++;
      tasks.set(id, { at: now + delayMs, cb });
      return id;
    },
    clearTimeout(id) {
      tasks.delete(id);
    },
  };

  function advanceBy(ms: number) {
    const target = now + ms;
    while (true) {
      let earliestId: number | null = null;
      let earliestAt = Infinity;
      for (const [id, task] of tasks.entries()) {
        if (task.at <= target && task.at < earliestAt) {
          earliestAt = task.at;
          earliestId = id;
        }
      }
      if (earliestId === null) {
        now = target;
        return;
      }
      const task = tasks.get(earliestId);
      tasks.delete(earliestId);
      now = earliestAt;
      task?.cb();
    }
  }

  return { timer, advanceBy, getNow: () => now };
}

describe('RateLimiter', () => {
  it('enforces max calls per window and min spacing', async () => {
    const { timer, advanceBy, getNow } = createFakeTimer();
    const limiter = new RateLimiter({ maxCallsPerWindow: 3, windowMs: 1000, timer });
    const firedAt: number[] = [];

    const promises = [1, 2, 3, 4].map((n) =>
      limiter.schedule(() => {
        firedAt.push(getNow());
        return n;
      }),
    );

    await Promise.resolve();
    expect(firedAt).toEqual([1000]);
    advanceBy(334);
    await Promise.resolve();
    expect(firedAt).toEqual([1000, 1334]);
    advanceBy(334);
    await Promise.resolve();
    expect(firedAt).toEqual([1000, 1334, 1668]);
    advanceBy(334);
    await Promise.resolve();
    expect(firedAt).toEqual([1000, 1334, 1668, 2002]);

    await expect(Promise.all(promises)).resolves.toEqual([1, 2, 3, 4]);
  });

  it('dispatches high priority items ahead of normal priority items', async () => {
    const { timer, advanceBy } = createFakeTimer();
    const limiter = new RateLimiter({ maxCallsPerWindow: 3, windowMs: 1000, timer });
    const order: string[] = [];

    const p1 = limiter.schedule(() => order.push('normal-1'), { priority: 'normal' });
    const p2 = limiter.schedule(() => order.push('normal-2'), { priority: 'normal' });
    const p3 = limiter.schedule(() => order.push('high-1'), { priority: 'high' });

    advanceBy(1000);
    await Promise.all([p1, p2, p3]);
    expect(order).toEqual(['normal-1', 'high-1', 'normal-2']);
  });

  it('supports pause, resume, backoff, and AbortSignal cancellation', async () => {
    const { timer, advanceBy } = createFakeTimer();
    const limiter = new RateLimiter({ maxCallsPerWindow: 3, windowMs: 1000, timer });
    const ran = vi.fn();

    limiter.pause();
    const ac = new AbortController();
    const pAborted = limiter.schedule(ran, { signal: ac.signal });
    const pKept = limiter.schedule(() => 'ok');

    ac.abort();
    await expect(pAborted).rejects.toThrow('Request aborted');
    expect(ran).not.toHaveBeenCalled();

    limiter.backoff(500);
    limiter.resume();
    advanceBy(499);
    expect(limiter.pendingCount).toBe(1);
    advanceBy(1);
    await expect(pKept).resolves.toBe('ok');
  });
});
