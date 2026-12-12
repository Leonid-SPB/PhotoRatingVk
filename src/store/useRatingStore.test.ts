import { beforeEach, describe, expect, it } from 'vitest';
import type { RatingResultSnapshot, VkPhoto } from '../domain/types';
import { buildRatingCacheKey, useRatingStore } from './useRatingStore';

function makePhoto(id: number): VkPhoto {
  return {
    id,
    album_id: 101,
    owner_id: 1,
    date: 1700000000 + id,
    text: '',
    sizes: [],
    likes: { count: id * 10 },
    comments: { count: id },
    reposts: { count: 1 },
  };
}

function makeSnapshot(ownerId: number): RatingResultSnapshot {
  return {
    target: { ownerId, entityType: 'user', screenName: `id${ownerId}`, title: `User ${ownerId}` },
    albumId: 'all',
    albumTitle: 'All',
    serviceAlbums: { wall: true, profile: true, saved: true },
    metric: 'likes',
    topN: 500,
    preScanFilter: { dateFrom: null, dateTo: null },
    wasServerPruned: false,
    isPartial: false,
    totalPhotosInScope: 5,
    scannedPhotosCount: 5,
    ratedPhotosCount: 5,
    photos: [makePhoto(1), makePhoto(2)],
    albumTitleMap: {},
    completedAt: Date.now(),
  };
}

describe('useRatingStore', () => {
  beforeEach(() => {
    useRatingStore.getState().resetAll();
  });

  it('evicts oldest session cache entries beyond LRU cap of 5', () => {
    const store = useRatingStore.getState();
    for (let i = 1; i <= 7; i += 1) {
      const key = buildRatingCacheKey({
        ownerId: i,
        albumId: 'all',
        serviceAlbums: { wall: true, profile: true, saved: true },
        metric: 'likes',
        topN: 500,
        preScanFilter: { dateFrom: null, dateTo: null },
      });
      store.setResultSnapshot(makeSnapshot(i), key);
    }

    expect(useRatingStore.getState().sessionCacheOrder).toHaveLength(5);
    expect(useRatingStore.getState().sessionCacheOrder[0]?.startsWith('7|')).toBe(true);
    expect(useRatingStore.getState().sessionCacheOrder.some((k) => k.startsWith('1|'))).toBe(false);
  });

  it('supports Shift+Click range selection, Top-N selection, and page toggle without a 10-photo cap', () => {
    const photos = Array.from({ length: 15 }, (_, i) => makePhoto(i + 1));
    const store = useRatingStore.getState();

    // Select index 1, then Shift+Click index 4 -> selects indices 1..4 (4 photos)
    store.togglePhotoSelection(photos[1]!, photos, 1, false);
    store.togglePhotoSelection(photos[4]!, photos, 4, true);
    expect(useRatingStore.getState().selectedPhotoKeys).toEqual(['1_2', '1_3', '1_4', '1_5']);

    // Page toggle selects all 15 photos (proving no 10-photo cap)
    store.toggleSelectPage(photos);
    expect(useRatingStore.getState().selectedPhotoKeys).toHaveLength(15);

    // Second page toggle deselects all 15
    store.toggleSelectPage(photos);
    expect(useRatingStore.getState().selectedPhotoKeys).toHaveLength(0);

    // Top 10 selects first 10
    store.selectTopNPhotos(photos, 10);
    expect(useRatingStore.getState().selectedPhotoKeys).toHaveLength(10);
  });
});
