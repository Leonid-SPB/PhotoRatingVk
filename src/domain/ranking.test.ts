import { describe, expect, it } from 'vitest';
import { buildAlbumTitleMap, sortAndFilterAlbums } from './albums';
import { getPhotoFullUrl, getPhotoThumbUrl, paginatePhotos } from './photos';
import {
  applyPostScanFilters,
  countActivePostScanFilters,
  getAvailableAlbumsFromPhotos,
  getPhotoScore,
  mergeScannedBatch,
} from './ranking';
import type { VkPhoto } from './types';

function makePhoto(overrides: Partial<VkPhoto> & { id: number }): VkPhoto {
  return {
    owner_id: 1,
    album_id: 101,
    date: Date.UTC(2025, 5, 10) / 1000,
    text: '',
    sizes: [
      { type: 's', url: 'https://img/s.jpg', width: 130, height: 90 },
      { type: 'p', url: 'https://img/p.jpg', width: 320, height: 220 },
      { type: 'y', url: 'https://img/y.jpg', width: 1280, height: 960 },
    ],
    likes: { count: 10 },
    comments: { count: 2 },
    reposts: { count: 1 },
    ...overrides,
  };
}

describe('ranking, albums, and photo helpers', () => {
  it('computes all 5 ranking metric scores accurately', () => {
    const p = makePhoto({
      id: 1,
      likes: { count: 50 },
      comments: { count: 10 },
      reposts: { count: 5 },
      date: 1700000000,
    });

    expect(getPhotoScore(p, 'likes')).toBe(50);
    expect(getPhotoScore(p, 'comments')).toBe(10);
    expect(getPhotoScore(p, 'reposts')).toBe(5);
    expect(getPhotoScore(p, 'engagement')).toBe(50 + 10 * 2 + 5 * 3);
    expect(getPhotoScore(p, 'date')).toBe(1700000000);
  });

  it('deduplicates photos across batches and dynamically raises minScore when Top-N saturates', () => {
    const seen = new Set<string>();
    const batch1 = [
      makePhoto({ id: 1, likes: { count: 50 } }),
      makePhoto({ id: 2, likes: { count: 100 } }),
      makePhoto({ id: 3, likes: { count: 20 } }),
    ];

    const m1 = mergeScannedBatch({
      existing: [],
      seenKeys: seen,
      incoming: batch1,
      metric: 'likes',
      topN: 100,
      currentMinScore: 1,
    });
    expect(m1.photos.map((p) => p.id)).toEqual([2, 1, 3]);
    expect(m1.nextMinScore).toBe(1);

    // Simulate bounded topN saturation (100 items) with duplicates ignored
    const bigBatch = Array.from({ length: 105 }, (_, i) =>
      makePhoto({ id: 10 + i, likes: { count: 200 + i } }),
    );
    const dupBatch = [makePhoto({ id: 1, likes: { count: 9999 } }), ...bigBatch];
    const m2 = mergeScannedBatch({
      existing: m1.photos,
      seenKeys: seen,
      incoming: dupBatch,
      metric: 'likes',
      topN: 100,
      currentMinScore: m1.nextMinScore,
    });
    expect(m2.photos).toHaveLength(100);
    expect(m2.pruned).toBe(true);
    expect(m2.photos[0]?.id).toBe(114); // likes 304
    expect(m2.nextMinScore).toBe(205); // 100th photo score
  });

  it('applies uncapped post-scan filters and builds album facets', () => {
    const photos = [
      makePhoto({
        id: 1,
        album_id: 101,
        likes: { count: 2500 },
        comments: { count: 30 },
        text: 'Sunset over mountains',
        date: Date.UTC(2025, 6, 15) / 1000,
      }),
      makePhoto({
        id: 2,
        album_id: -7,
        likes: { count: 1200 },
        comments: { count: 5 },
        text: 'Coffee morning',
        date: Date.UTC(2024, 1, 10) / 1000,
      }),
    ];

    const filter = {
      minLikes: 1500,
      minComments: 10,
      minReposts: null,
      minEngagement: 2500,
      dateFrom: '2025-01-01',
      dateTo: '2025-12-31',
      textQuery: 'MOUNTAIN',
      albumId: 101,
    };
    expect(countActivePostScanFilters(filter)).toBe(7);
    expect(applyPostScanFilters(photos, filter).map((p) => p.id)).toEqual([1]);

    const facets = getAvailableAlbumsFromPhotos(photos, { 101: 'Trips', [-7]: 'Wall' });
    expect(facets).toHaveLength(2);
  });

  it('sorts albums cleanly, builds resilient title maps, and resolves photo sizes & pagination', async () => {
    const albums = sortAndFilterAlbums(
      [
        { id: -9000, owner_id: -10, title: 'Tagged', size: 1 },
        { id: -15, owner_id: -10, title: 'Saved', size: 2 },
        { id: 2, owner_id: -10, title: 'Beta', size: 3 },
        { id: -7, owner_id: -10, title: 'Wall', size: 4 },
        { id: 1, owner_id: -10, title: 'Alpha', size: 5 },
      ],
      -10,
    );
    expect(albums.map((a) => a.id)).toEqual([-7, 1, 2]);

    const titleMap = await buildAlbumTitleMap(
      [{ id: 101, owner_id: 1, title: 'Trips', size: 10 }],
      [
        makePhoto({ id: 1, album_id: 101 }),
        makePhoto({ id: 2, album_id: 999 }),
        makePhoto({ id: 3, album_id: -7 }),
      ],
      async () => {
        throw new Error('Network fail');
      },
      'en',
    );
    expect(titleMap[101]).toBe('Trips');
    expect(titleMap[999]).toBe('Album #999');
    expect(titleMap[-7]).toBe('Wall Photos');

    const sample = makePhoto({ id: 5 });
    expect(getPhotoThumbUrl(sample)).toBe('https://img/p.jpg');
    expect(getPhotoFullUrl(sample)).toBe('https://img/y.jpg');

    const paged = paginatePhotos([sample, makePhoto({ id: 6 }), makePhoto({ id: 7 })], 2, 2);
    expect(paged.page).toBe(2);
    expect(paged.totalPages).toBe(2);
    expect(paged.items.map((p) => p.id)).toEqual([7]);
  });
});
