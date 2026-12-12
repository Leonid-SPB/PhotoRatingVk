import { describe, expect, it } from 'vitest';
import type { RatingScanCheckpoint } from '../domain/types';
import { createMemoryTaskDb } from './taskDb';

function makeCheckpoint(id: string, updatedAt: number): RatingScanCheckpoint {
  return {
    id,
    type: 'rating_scan',
    status: 'paused',
    createdAt: 1000,
    updatedAt,
    target: {
      ownerId: 100001,
      entityType: 'user',
      screenName: 'id100001',
      title: 'Test User',
    },
    albumId: 'all',
    albumTitle: 'All albums',
    serviceAlbums: { wall: true, profile: true, saved: true },
    metric: 'likes',
    topN: 500,
    preScanFilter: { dateFrom: null, dateTo: null },
    phases: [{ source: 'regular', totalCount: 100, offset: 40, done: false }],
    totalPhotos: 100,
    scannedPhotos: 40,
    ratedPhotos: 35,
    currentMinScore: 1,
    wasServerPruned: false,
    collectedPhotos: [],
    seenPhotoKeys: [],
  };
}

describe('TaskDb (memory implementation)', () => {
  it('saves, lists in reverse updatedAt order, clones safely, and deletes checkpoints', async () => {
    const db = createMemoryTaskDb();

    const cp1 = makeCheckpoint('cp1', 100);
    const cp2 = makeCheckpoint('cp2', 300);
    await db.saveCheckpoint(cp1);
    await db.saveCheckpoint(cp2);

    // Mutating original object does not affect stored copy
    cp1.scannedPhotos = 999;
    expect((await db.getCheckpoint('cp1'))?.scannedPhotos).toBe(40);

    const listed = await db.listCheckpoints();
    expect(listed.map((c) => c.id)).toEqual(['cp2', 'cp1']);

    await db.deleteCheckpoint('cp2');
    expect((await db.listCheckpoints()).map((c) => c.id)).toEqual(['cp1']);

    await db.clearCheckpoints();
    expect(await db.listCheckpoints()).toEqual([]);
  });
});
