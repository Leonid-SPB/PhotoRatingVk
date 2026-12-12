import { VkApiEndpoints } from '../api/endpoints';
import { RateLimiter } from '../api/rateLimiter';
import { ReliableVkApiClient } from '../api/vkClient';
import type { VkBridgeAdapter } from '../platform/vkBridge';
import { PreferencesStore, RecentTargetsStore } from '../storage/preferencesStore';
import { createTaskDb, type TaskDb } from '../storage/taskDb';
import { TaskEngine } from '../tasks/taskEngine';
import { BackgroundWorkerClient } from '../workers/workerClient';

export interface AppRuntime {
  readonly bridge: VkBridgeAdapter;
  readonly worker: BackgroundWorkerClient;
  readonly rateLimiter: RateLimiter;
  readonly apiClient: ReliableVkApiClient;
  readonly endpoints: VkApiEndpoints;
  readonly preferencesStore: PreferencesStore;
  readonly recentTargetsStore: RecentTargetsStore;
  readonly taskDb: TaskDb;
  readonly taskEngine: TaskEngine;
  dispose(): void;
}

export interface CreateAppRuntimeOptions {
  bridge: VkBridgeAdapter;
  accessToken: string;
  isMobileWebView: boolean;
  onAuthRequired?: () => Promise<string | null>;
}

export function createAppRuntime(options: CreateAppRuntimeOptions): AppRuntime {
  const worker = new BackgroundWorkerClient();
  const timer = worker.createTimerAdapter();
  const rateLimiter = options.bridge.isMock
    ? new RateLimiter({ timer, maxCallsPerWindow: 100, windowMs: 1000, minSpacingMs: 0 })
    : new RateLimiter({ timer });
  const preferencesStore = new PreferencesStore(options.bridge);
  const recentTargetsStore = new RecentTargetsStore(options.bridge);
  const taskDb = createTaskDb();
  const taskEngine = new TaskEngine({
    taskDb,
    isMobileWebView: options.isMobileWebView,
  });
  taskEngine.attachLifecycleHooks();

  const apiClient = new ReliableVkApiClient({
    bridge: options.bridge,
    accessToken: options.accessToken,
    rateLimiter,
    timer,
    onAuthRequired: options.onAuthRequired
      ? async () => {
          const wasRunning = taskEngine.getSnapshot().status === 'running';
          if (wasRunning) {
            taskEngine.pause('auth');
          }
          const newToken = await options.onAuthRequired!();
          if (newToken && wasRunning && taskEngine.getSnapshot().pauseReason === 'auth') {
            taskEngine.resume();
          }
          return newToken;
        }
      : undefined,
    onCaptchaRequired: () => {
      if (taskEngine.getSnapshot().status === 'running') {
        taskEngine.pause('captcha');
      }
      return undefined;
    },
  });

  const endpoints = new VkApiEndpoints(apiClient);

  return {
    bridge: options.bridge,
    worker,
    rateLimiter,
    apiClient,
    endpoints,
    preferencesStore,
    recentTargetsStore,
    taskDb,
    taskEngine,
    dispose() {
      taskEngine.detachLifecycleHooks();
      rateLimiter.clearPending();
      worker.dispose();
    },
  };
}
