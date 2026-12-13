import type { RatingScanCheckpoint, TaskStatus, TaskType } from '../domain/types';
import type { TaskDb } from '../storage/taskDb';

export type PauseReason = 'manual' | 'offline' | 'background' | 'auth' | 'captcha' | null;

export interface TaskSnapshot {
  id: string | null;
  type: TaskType | null;
  status: TaskStatus;
  label: string;
  processed: number;
  total: number;
  ratedCount: number;
  percent: number;
  errorMessage: string | null;
  pauseReason: PauseReason;
  etaSeconds: number | null;
}

export interface TaskProgressUpdate {
  processed: number;
  total: number;
  ratedCount?: number;
  label?: string;
}

export interface TaskExecutionContext {
  readonly taskId: string;
  readonly signal: AbortSignal;
  isPaused(): boolean;
  isPartialStopRequested(): boolean;
  waitIfPaused(): Promise<void>;
  reportProgress(update: TaskProgressUpdate): void;
  saveCheckpoint(checkpoint: RatingScanCheckpoint): Promise<void>;
}

export interface TaskDefinition<TResult = void> {
  id?: string;
  type: TaskType;
  label: string;
  total: number;
  run: (ctx: TaskExecutionContext) => Promise<{ data: TResult; partial?: boolean }>;
}

export interface TaskEngineOptions {
  taskDb: TaskDb;
  isMobileWebView?: boolean;
  baseDocumentTitle?: string;
}

type SnapshotListener = (snapshot: TaskSnapshot) => void;

const IDLE_SNAPSHOT: TaskSnapshot = {
  id: null,
  type: null,
  status: 'idle',
  label: '',
  processed: 0,
  total: 0,
  ratedCount: 0,
  percent: 0,
  errorMessage: null,
  pauseReason: null,
  etaSeconds: null,
};

function createAbortError(): Error {
  const err = new Error('Task aborted');
  err.name = 'AbortError';
  return err;
}

export class TaskEngine {
  private readonly taskDb: TaskDb;
  private readonly isMobileWebView: boolean;
  private readonly baseTitle: string;

  private snapshot: TaskSnapshot = { ...IDLE_SNAPSHOT };
  private readonly listeners = new Set<SnapshotListener>();

  private activeController: AbortController | null = null;
  private partialStopRequested = false;
  private resumeWaiters: Array<() => void> = [];
  private latestCheckpoint: RatingScanCheckpoint | null = null;
  private releaseWebLock: (() => void) | null = null;
  private lifecycleAttached = false;
  private activeElapsedMs = 0;
  private runSegmentStartMs: number | null = null;

  constructor(options: TaskEngineOptions) {
    this.taskDb = options.taskDb;
    this.isMobileWebView = options.isMobileWebView ?? false;
    this.baseTitle =
      options.baseDocumentTitle ??
      (typeof document !== 'undefined' && document.title ? document.title : 'Рейтинг Фото 3.0');
  }

  getSnapshot(): TaskSnapshot {
    return { ...this.snapshot };
  }

  get isBusy(): boolean {
    return this.snapshot.status === 'running' || this.snapshot.status === 'paused';
  }

  subscribe(listener: SnapshotListener): () => void {
    this.listeners.add(listener);
    listener(this.getSnapshot());
    return () => {
      this.listeners.delete(listener);
    };
  }

  private computeEtaSeconds(next: TaskSnapshot): number | null {
    if (
      next.status !== 'running' ||
      next.total <= 0 ||
      next.processed < 50 ||
      next.processed >= next.total
    ) {
      return null;
    }
    const now = Date.now();
    const elapsedMs =
      this.activeElapsedMs + (this.runSegmentStartMs !== null ? now - this.runSegmentStartMs : 0);
    if (elapsedMs < 1500) {
      return null;
    }
    const itemsPerSec = next.processed / (elapsedMs / 1000);
    if (itemsPerSec <= 0) return null;
    return Math.max(1, Math.round((next.total - next.processed) / itemsPerSec));
  }

  private emit(patch: Partial<TaskSnapshot>): void {
    const next: TaskSnapshot = { ...this.snapshot, ...patch };
    next.percent =
      next.total > 0 ? Math.min(100, Math.round((next.processed / next.total) * 100)) : 0;
    next.etaSeconds = this.computeEtaSeconds(next);
    this.snapshot = next;

    this.updateDocumentTitle();
    for (const listener of this.listeners) {
      listener(this.getSnapshot());
    }
  }

  private updateDocumentTitle(): void {
    if (typeof document === 'undefined') return;
    if (this.snapshot.status === 'running') {
      document.title = `[${this.snapshot.percent}%] ${this.baseTitle}`;
    } else if (this.snapshot.status === 'paused') {
      document.title = `[⏸ ${this.snapshot.percent}%] ${this.baseTitle}`;
    } else {
      document.title = this.baseTitle;
    }
  }

  private acquireWebLock(): void {
    if (typeof navigator === 'undefined' || !('locks' in navigator)) return;
    if (this.releaseWebLock) return;

    void navigator.locks
      .request('photorating-active-task', () => {
        return new Promise<void>((resolve) => {
          this.releaseWebLock = resolve;
        });
      })
      .catch(() => undefined);
  }

  private clearWebLock(): void {
    if (this.releaseWebLock) {
      this.releaseWebLock();
      this.releaseWebLock = null;
    }
  }

  private readonly onOffline = () => {
    if (this.snapshot.status === 'running') {
      this.pause('offline');
    }
  };

  private readonly onOnline = () => {
    if (this.snapshot.status === 'paused' && this.snapshot.pauseReason === 'offline') {
      this.resume();
    }
  };

  private readonly onVisibilityChange = () => {
    if (typeof document === 'undefined') return;
    if (document.visibilityState === 'hidden' && this.isBusy) {
      if (this.isMobileWebView && this.snapshot.status === 'running') {
        this.pause('background');
      } else if (this.latestCheckpoint) {
        void this.taskDb.saveCheckpoint({
          ...this.latestCheckpoint,
          updatedAt: Date.now(),
        });
      }
    }
  };

  private readonly onPageHide = () => {
    if (this.isBusy && this.latestCheckpoint) {
      void this.taskDb.saveCheckpoint({
        ...this.latestCheckpoint,
        status: 'paused',
        updatedAt: Date.now(),
      });
    }
  };

  attachLifecycleHooks(): void {
    if (this.lifecycleAttached || typeof window === 'undefined') return;
    this.lifecycleAttached = true;
    window.addEventListener('offline', this.onOffline);
    window.addEventListener('online', this.onOnline);
    window.addEventListener('pagehide', this.onPageHide);
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', this.onVisibilityChange);
    }
  }

  detachLifecycleHooks(): void {
    if (!this.lifecycleAttached || typeof window === 'undefined') return;
    this.lifecycleAttached = false;
    window.removeEventListener('offline', this.onOffline);
    window.removeEventListener('online', this.onOnline);
    window.removeEventListener('pagehide', this.onPageHide);
    if (typeof document !== 'undefined') {
      document.removeEventListener('visibilitychange', this.onVisibilityChange);
    }
  }

  pause(reason: Exclude<PauseReason, null> = 'manual'): void {
    if (this.snapshot.status !== 'running') return;
    if (this.runSegmentStartMs !== null) {
      this.activeElapsedMs += Math.max(0, Date.now() - this.runSegmentStartMs);
      this.runSegmentStartMs = null;
    }
    this.emit({ status: 'paused', pauseReason: reason });

    if (this.latestCheckpoint) {
      const pausedCp: RatingScanCheckpoint = {
        ...this.latestCheckpoint,
        status: 'paused',
        updatedAt: Date.now(),
      };
      this.latestCheckpoint = pausedCp;
      void this.taskDb.saveCheckpoint(pausedCp);
    }
  }

  resume(): void {
    if (this.snapshot.status !== 'paused') return;
    this.runSegmentStartMs = Date.now();
    this.emit({ status: 'running', pauseReason: null });

    if (this.latestCheckpoint) {
      const runningCp: RatingScanCheckpoint = {
        ...this.latestCheckpoint,
        status: 'running',
        updatedAt: Date.now(),
      };
      this.latestCheckpoint = runningCp;
      void this.taskDb.saveCheckpoint(runningCp);
    }

    const waiters = this.resumeWaiters.splice(0);
    for (const wake of waiters) {
      wake();
    }
  }

  /**
   * Stops the active scan gracefully at the current batch boundary and lets the runner
   * finalize & publish whatever top results have already been gathered.
   */
  stopWithPartial(): void {
    if (!this.isBusy) return;
    this.partialStopRequested = true;

    const waiters = this.resumeWaiters.splice(0);
    for (const wake of waiters) {
      wake();
    }
  }

  abort(): void {
    if (!this.isBusy) return;
    this.partialStopRequested = false;
    this.activeController?.abort();

    const waiters = this.resumeWaiters.splice(0);
    for (const wake of waiters) {
      wake();
    }
  }

  reset(): void {
    if (this.isBusy) {
      this.abort();
    }
    this.latestCheckpoint = null;
    this.partialStopRequested = false;
    this.emit({ ...IDLE_SNAPSHOT });
  }

  async runTask<TResult>(
    def: TaskDefinition<TResult>,
  ): Promise<{ snapshot: TaskSnapshot; data?: TResult }> {
    if (this.isBusy) {
      throw new Error('Another task is already active');
    }

    const taskId =
      def.id ?? `task_${def.type}_${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    const controller = new AbortController();
    this.activeController = controller;
    this.partialStopRequested = false;
    this.latestCheckpoint = null;
    this.activeElapsedMs = 0;
    this.runSegmentStartMs = Date.now();

    this.acquireWebLock();
    this.emit({
      id: taskId,
      type: def.type,
      status: 'running',
      label: def.label,
      processed: 0,
      total: def.total,
      ratedCount: 0,
      errorMessage: null,
      pauseReason: null,
    });

    const ctx: TaskExecutionContext = {
      taskId,
      signal: controller.signal,
      isPaused: () => this.snapshot.status === 'paused',
      isPartialStopRequested: () => this.partialStopRequested,
      waitIfPaused: async () => {
        if (controller.signal.aborted) {
          throw createAbortError();
        }
        while (this.snapshot.status === 'paused' && !this.partialStopRequested) {
          await new Promise<void>((resolve) => {
            this.resumeWaiters.push(resolve);
          });
          if (controller.signal.aborted) {
            throw createAbortError();
          }
        }
      },
      reportProgress: (update: TaskProgressUpdate) => {
        if (this.snapshot.id !== taskId) return;
        this.emit({
          processed: update.processed,
          total: update.total,
          ratedCount: update.ratedCount ?? this.snapshot.ratedCount,
          label: update.label ?? this.snapshot.label,
        });
      },
      saveCheckpoint: async (checkpoint: RatingScanCheckpoint) => {
        const synced: RatingScanCheckpoint = {
          ...checkpoint,
          id: taskId,
          status: this.snapshot.status === 'paused' ? 'paused' : 'running',
          updatedAt: Date.now(),
        };
        this.latestCheckpoint = synced;
        await this.taskDb.saveCheckpoint(synced);
      },
    };

    try {
      const result = await def.run(ctx);
      if (controller.signal.aborted) {
        await this.taskDb.deleteCheckpoint(taskId);
        this.emit({ status: 'aborted', pauseReason: null });
        return { snapshot: this.getSnapshot() };
      }

      await this.taskDb.deleteCheckpoint(taskId);
      if (result.partial || this.partialStopRequested) {
        this.emit({ status: 'partial', pauseReason: null });
      } else {
        this.emit({
          status: 'completed',
          pauseReason: null,
          processed: Math.max(this.snapshot.processed, this.snapshot.total),
        });
      }
      return { snapshot: this.getSnapshot(), data: result.data };
    } catch (err) {
      const isAbort =
        controller.signal.aborted || (err instanceof Error && err.name === 'AbortError');

      if (isAbort) {
        await this.taskDb.deleteCheckpoint(taskId);
        this.emit({ status: 'aborted', pauseReason: null });
      } else {
        const errorMessage = err instanceof Error ? err.message : String(err);
        const cp = this.latestCheckpoint as RatingScanCheckpoint | null;
        if (cp) {
          await this.taskDb.saveCheckpoint({
            ...cp,
            status: 'failed',
            updatedAt: Date.now(),
          });
        }
        this.emit({
          status: 'failed',
          pauseReason: null,
          errorMessage,
        });
      }
      return { snapshot: this.getSnapshot() };
    } finally {
      this.activeController = null;
      this.partialStopRequested = false;
      this.runSegmentStartMs = null;
      this.clearWebLock();
    }
  }
}
