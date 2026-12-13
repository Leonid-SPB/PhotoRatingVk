import { describe, expect, it, vi } from 'vitest';
import { VkApiEndpoints } from '../../api/endpoints';
import { RateLimiter } from '../../api/rateLimiter';
import { ReliableVkApiClient } from '../../api/vkClient';
import type { RatingScanCheckpoint, RatingTarget } from '../../domain/types';
import { createMockVkBridge } from '../../platform/mockBridge';
import { createMemoryTaskDb } from '../../storage/taskDb';
import { TaskEngine } from '../taskEngine';
import { buildPartialResultFromCheckpoint, runRatingScan } from './ratingScanRunner';

function createHarness(userId = 100001) {
  const bridge = createMockVkBridge(userId);
  const client = new ReliableVkApiClient({
    bridge,
    accessToken: 'mock',
    rateLimiter: new RateLimiter({ maxCallsPerWindow: 100, windowMs: 1000, minSpacingMs: 0 }),
  });
  const endpoints = new VkApiEndpoints(client);
  const taskDb = createMemoryTaskDb();
  const taskEngine = new TaskEngine({ taskDb });
  return { bridge, client, endpoints, taskDb, taskEngine };
}

const SELF_TARGET: RatingTarget = {
  ownerId: 100001,
  entityType: 'user',
  screenName: 'id100001',
  title: 'Алексей Смирнов',
  isSelf: true,
};

const GROUP_TARGET: RatingTarget = {
  ownerId: -30666517,
  entityType: 'community',
  communitySubtype: 'page',
  screenName: 'tproger',
  title: 'Типичный программист',
};

describe('RatingScanRunner', () => {
  it('scans all albums + enabled service albums, ranks by engagement, and skips Saved for communities', async () => {
    const { endpoints, taskEngine } = createHarness(100001);

    const userRun = await runRatingScan({
      endpoints,
      taskEngine,
      target: SELF_TARGET,
      albumId: 'all',
      albumTitle: 'All albums',
      knownAlbums: [],
      serviceAlbums: { wall: true, profile: true, saved: true },
      metric: 'engagement',
      topN: 500,
      preScanFilter: { dateFrom: null, dateTo: null },
      lang: 'en',
    });

    expect(userRun.status).toBe('completed');
    expect(userRun.result?.isPartial).toBe(false);
    expect(userRun.result?.scannedPhotosCount).toBe(66); // 38 regular + 12 wall + 6 profile + 10 saved
    expect(userRun.result?.photos.length).toBeGreaterThan(0);

    // Verify descending engagement ordering
    const photos = userRun.result?.photos ?? [];
    for (let i = 1; i < photos.length; i += 1) {
      const prev = photos[i - 1]!;
      const curr = photos[i]!;
      const sPrev = prev.likes.count + prev.comments.count * 2 + prev.reposts.count * 3;
      const sCurr = curr.likes.count + curr.comments.count * 2 + curr.reposts.count * 3;
      expect(sPrev).toBeGreaterThanOrEqual(sCurr);
    }

    // Community skips Saved even if toggle is true
    const groupRun = await runRatingScan({
      endpoints,
      taskEngine,
      target: GROUP_TARGET,
      albumId: 'all',
      albumTitle: 'All albums',
      knownAlbums: [],
      serviceAlbums: { wall: true, profile: true, saved: true },
      metric: 'likes',
      topN: 500,
      preScanFilter: { dateFrom: null, dateTo: null },
    });
    expect(groupRun.status).toBe('completed');
    expect(groupRun.result?.scannedPhotosCount).toBe(54); // 26 regular + 24 wall + 4 profile
  });

  it('dynamically steps down execute chunk count (3 -> 2 -> 1 -> direct photos.get) on VK error 13', async () => {
    const baseBridge = createMockVkBridge(100001);
    const seenChunkSizes: number[] = [];
    let directCalls = 0;

    const bridge = {
      ...baseBridge,
      callApiMethod: vi.fn(async (method, params) => {
        if (method === 'execute') {
          const m = /var maxC=(\d+)/.exec(String(params.code));
          if (m?.[1]) seenChunkSizes.push(Number(m[1]));
          throw { error_data: { error_code: 13, error_msg: 'Too many operations' } };
        }
        if (method === 'photos.get' && Number(params.count) > 0) {
          directCalls += 1;
        }
        return baseBridge.callApiMethod(method, params);
      }),
    };

    const client = new ReliableVkApiClient({
      bridge,
      accessToken: 'mock',
      rateLimiter: new RateLimiter({ maxCallsPerWindow: 100, windowMs: 1000, minSpacingMs: 0 }),
    });
    const endpoints = new VkApiEndpoints(client);
    const taskEngine = new TaskEngine({ taskDb: createMemoryTaskDb() });

    const run = await runRatingScan({
      endpoints,
      taskEngine,
      target: SELF_TARGET,
      albumId: 101,
      albumTitle: 'Путешествия 2025',
      knownAlbums: [{ id: 101, owner_id: 100001, title: 'Путешествия 2025', size: 22 }],
      serviceAlbums: { wall: false, profile: false, saved: false },
      metric: 'likes',
      topN: 500,
      preScanFilter: { dateFrom: null, dateTo: null },
    });

    expect(run.status).toBe('completed');
    expect(seenChunkSizes).toEqual([3, 2, 1]);
    expect(directCalls).toBe(1);
    expect(run.result?.scannedPhotosCount).toBe(22);
  });

  it('supports resuming from a saved checkpoint and building partial results from a checkpoint', async () => {
    const { endpoints, taskEngine } = createHarness(100001);

    const checkpoint: RatingScanCheckpoint = {
      id: 'saved_cp_1',
      type: 'rating_scan',
      status: 'paused',
      createdAt: 1000,
      updatedAt: 2000,
      target: SELF_TARGET,
      albumId: 'all',
      albumTitle: 'All albums',
      serviceAlbums: { wall: true, profile: false, saved: false },
      metric: 'likes',
      topN: 500,
      preScanFilter: { dateFrom: null, dateTo: null },
      phases: [
        { source: 'regular', totalCount: 38, offset: 38, done: true },
        { source: 'wall', totalCount: 12, offset: 0, done: false },
      ],
      totalPhotos: 50,
      scannedPhotos: 38,
      ratedPhotos: 30,
      currentMinScore: 1,
      wasServerPruned: false,
      collectedPhotos: [],
      seenPhotoKeys: [],
    };

    const partialSnap = await buildPartialResultFromCheckpoint(checkpoint, endpoints, [], 'en');
    expect(partialSnap.isPartial).toBe(true);
    expect(partialSnap.scannedPhotosCount).toBe(38);

    const resumed = await runRatingScan({
      endpoints,
      taskEngine,
      target: SELF_TARGET,
      albumId: 'all',
      albumTitle: 'All albums',
      knownAlbums: [],
      serviceAlbums: { wall: true, profile: false, saved: false },
      metric: 'likes',
      topN: 500,
      preScanFilter: { dateFrom: null, dateTo: null },
      resumeFromCheckpoint: checkpoint,
    });

    expect(resumed.status).toBe('completed');
    expect(resumed.result?.scannedPhotosCount).toBe(50);
    expect(resumed.result?.photos.length).toBeGreaterThan(0);
  });

  it('pauses on VK captcha (error 14) and resumes cleanly without failing the task', async () => {
    const baseBridge = createMockVkBridge(100001);
    let captchaThrown = false;

    const bridge = {
      ...baseBridge,
      callApiMethod: vi.fn(async (method, params) => {
        if (method === 'execute' && !captchaThrown) {
          captchaThrown = true;
          throw { error_data: { error_code: 14, error_msg: 'Captcha needed' } };
        }
        return baseBridge.callApiMethod(method, params);
      }),
    };

    const client = new ReliableVkApiClient({
      bridge,
      accessToken: 'mock',
      rateLimiter: new RateLimiter({ maxCallsPerWindow: 100, windowMs: 1000, minSpacingMs: 0 }),
    });
    const endpoints = new VkApiEndpoints(client);
    const taskEngine = new TaskEngine({ taskDb: createMemoryTaskDb() });

    let observedCaptchaPause = false;
    const unsub = taskEngine.subscribe((snap) => {
      if (snap.status === 'paused' && snap.pauseReason === 'captcha') {
        observedCaptchaPause = true;
        setTimeout(() => taskEngine.resume(), 5);
      }
    });

    const run = await runRatingScan({
      endpoints,
      taskEngine,
      target: SELF_TARGET,
      albumId: 101,
      albumTitle: 'Путешествия 2025',
      knownAlbums: [{ id: 101, owner_id: 100001, title: 'Путешествия 2025', size: 22 }],
      serviceAlbums: { wall: false, profile: false, saved: false },
      metric: 'engagement',
      topN: 500,
      preScanFilter: { dateFrom: null, dateTo: null },
    });
    unsub();

    expect(observedCaptchaPause).toBe(true);
    expect(run.status).toBe('completed');
    expect(run.result?.scannedPhotosCount).toBe(22);
  });

  it('reports counting and album-title enrichment stage labels during scan', async () => {
    const { endpoints, taskEngine } = createHarness(100001);
    const seenLabels: string[] = [];
    const unsub = taskEngine.subscribe((snap) => {
      if (snap.label && seenLabels[seenLabels.length - 1] !== snap.label) {
        seenLabels.push(snap.label);
      }
    });

    const run = await runRatingScan({
      endpoints,
      taskEngine,
      target: SELF_TARGET,
      albumId: 'all',
      albumTitle: 'All albums',
      knownAlbums: [],
      serviceAlbums: { wall: true, profile: false, saved: false },
      metric: 'engagement',
      topN: 500,
      preScanFilter: { dateFrom: null, dateTo: null },
      lang: 'en',
      countingLabel: 'Counting photos',
      albumTitlesLabel: 'Loading album titles',
    });
    unsub();

    expect(run.status).toBe('completed');
    expect(seenLabels.some((l) => l.startsWith('Counting photos'))).toBe(true);
    expect(seenLabels).toContain('Loading album titles');
  });
});
