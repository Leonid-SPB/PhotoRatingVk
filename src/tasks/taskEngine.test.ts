import { describe, expect, it } from 'vitest';
import { createMemoryTaskDb } from '../storage/taskDb';
import { TaskEngine } from './taskEngine';

describe('TaskEngine', () => {
  it('supports pause, resume, document title progress, and completion', async () => {
    const db = createMemoryTaskDb();
    const engine = new TaskEngine({ taskDb: db, baseDocumentTitle: 'Photo Rating 3.0' });
    const steps: number[] = [];

    const taskPromise = engine.runTask<string>({
      type: 'rating_scan',
      label: 'Scanning',
      total: 4,
      run: async (ctx) => {
        for (let i = 1; i <= 4; i += 1) {
          await ctx.waitIfPaused();
          steps.push(i);
          ctx.reportProgress({ processed: i, total: 4, ratedCount: i });
          if (i === 2) {
            engine.pause('manual');
            setTimeout(() => engine.resume(), 15);
          }
        }
        return { data: 'done' };
      },
    });

    const outcome = await taskPromise;
    expect(outcome.snapshot.status).toBe('completed');
    expect(outcome.data).toBe('done');
    expect(steps).toEqual([1, 2, 3, 4]);
    expect(document.title).toBe('Photo Rating 3.0');
  });

  it('supports Stop & Show Partial Results while paused without aborting', async () => {
    const db = createMemoryTaskDb();
    const engine = new TaskEngine({ taskDb: db });

    const taskPromise = engine.runTask<number[]>({
      type: 'rating_scan',
      label: 'Scanning',
      total: 10,
      run: async (ctx) => {
        const collected: number[] = [];
        for (let i = 1; i <= 10; i += 1) {
          await ctx.waitIfPaused();
          if (ctx.isPartialStopRequested()) {
            return { data: collected, partial: true };
          }
          collected.push(i);
          if (i === 3) {
            engine.pause('manual');
            setTimeout(() => engine.stopWithPartial(), 15);
          }
        }
        return { data: collected, partial: false };
      },
    });

    const outcome = await taskPromise;
    expect(outcome.snapshot.status).toBe('partial');
    expect(outcome.data).toEqual([1, 2, 3]);
  });

  it('aborts cleanly and clears saved checkpoints on discard', async () => {
    const db = createMemoryTaskDb();
    const engine = new TaskEngine({ taskDb: db });

    const taskPromise = engine.runTask<void>({
      id: 'abort_test',
      type: 'rating_scan',
      label: 'Scanning',
      total: 10,
      run: async (ctx) => {
        engine.pause('manual');
        setTimeout(() => engine.abort(), 15);
        await ctx.waitIfPaused();
        return { data: undefined };
      },
    });

    const outcome = await taskPromise;
    expect(outcome.snapshot.status).toBe('aborted');
    expect(await db.getCheckpoint('abort_test')).toBeNull();
  });
});
