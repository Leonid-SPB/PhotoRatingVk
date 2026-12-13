import { describe, expect, it } from 'vitest';
import type { VkPhoto } from './types';
import {
  buildStoryCaption,
  buildStoryPayload,
  pickStoryCollagePhotos,
} from './storyCardGenerator';

function makePhoto(id: number): VkPhoto {
  return {
    id,
    album_id: 101,
    owner_id: 100,
    date: 1735689600,
    text: '',
    sizes: [{ type: 'y', url: `https://vk.ru/img_${id}.jpg`, width: 1280, height: 960 }],
    likes: { count: 500 - id },
    comments: { count: 5 },
    reposts: { count: 2 },
  };
}

describe('storyCardGenerator', () => {
  it('picks balanced collage photo counts by default and preserves exact 2..9 user selections', () => {
    const mk = (n: number) => Array.from({ length: n }, (_, i) => makePhoto(i + 1));
    expect(pickStoryCollagePhotos(mk(1))).toHaveLength(1);
    expect(pickStoryCollagePhotos(mk(5))).toHaveLength(4);
    expect(pickStoryCollagePhotos(mk(7))).toHaveLength(6);
    expect(pickStoryCollagePhotos(mk(12))).toHaveLength(9);

    expect(pickStoryCollagePhotos(mk(5), true)).toHaveLength(5);
    expect(pickStoryCollagePhotos(mk(7), true)).toHaveLength(7);
    expect(pickStoryCollagePhotos(mk(12), true)).toHaveLength(9);
  });

  it('falls back cleanly to direct hero photo URL + clickable deep-link attachment when CORS fails', async () => {
    const photos = [makePhoto(1), makePhoto(2), makePhoto(3)];
    const deepLinkUrl = 'https://vk.ru/app54931713#uidGid=durov&albumId=0';

    const built = await buildStoryPayload({
      target: { ownerId: 1, entityType: 'user', screenName: 'durov', title: 'Pavel Durov' },
      albumTitle: 'All albums',
      metric: 'likes',
      preScanFilter: { dateFrom: null, dateTo: null },
      photos,
      deepLinkUrl,
      lang: 'en',
      appearance: 'dark',
      loadImageFn: async () => {
        throw new Error('CORS blocked');
      },
    });

    expect(built.mode).toBe('url_fallback');
    expect(built.params.backgroundType).toBe('image');
    expect(built.params.url).toBe('https://vk.ru/img_1.jpg');
    expect(built.params.attachment).toEqual({
      text: 'open',
      type: 'url',
      url: deepLinkUrl,
    });
  });

  it('builds descriptive localized Story captions with conditional date range and album context', () => {
    const fixedNow = new Date(Date.UTC(2026, 11, 12));

    expect(
      buildStoryCaption({
        albumId: 'all',
        albumTitle: 'All albums',
        metric: 'engagement',
        preScanFilter: { dateFrom: null, dateTo: null },
        lang: 'en',
        now: fixedNow,
      }),
    ).toBe('Best photos · by engagement');

    expect(
      buildStoryCaption({
        albumId: 'all',
        albumTitle: 'All albums',
        metric: 'engagement',
        preScanFilter: { dateFrom: '2025-01-01', dateTo: '2025-12-31' },
        lang: 'en',
        now: fixedNow,
      }),
    ).toBe('Best photos · by engagement · last year');

    expect(
      buildStoryCaption({
        albumId: 101,
        albumTitle: 'Путешествия',
        metric: 'likes',
        preScanFilter: { dateFrom: '2026-01-01', dateTo: '2026-12-31' },
        lang: 'ru',
        now: fixedNow,
      }),
    ).toBe('Лучшие фото · по лайкам · за этот год · Путешествия');

    expect(
      buildStoryCaption({
        albumId: -7,
        albumTitle: 'Wall Photos',
        metric: 'comments',
        preScanFilter: { dateFrom: '2024-03-01', dateTo: '2024-06-30' },
        lang: 'en',
        now: fixedNow,
      }),
    ).toBe('Best photos · by comments · 2024-03-01 — 2024-06-30 · Wall Photos');

    expect(
      buildStoryCaption({
        albumId: 'all',
        albumTitle: 'All albums',
        metric: 'date',
        preScanFilter: { dateFrom: null, dateTo: null },
        lang: 'en',
        now: fixedNow,
      }),
    ).toBe('Latest photos');

    expect(
      buildStoryCaption({
        albumId: 101,
        albumTitle: 'Путешествия',
        metric: 'date',
        preScanFilter: { dateFrom: '2025-01-01', dateTo: '2025-12-31' },
        lang: 'ru',
        now: fixedNow,
      }),
    ).toBe('Последние фото · за прошлый год · Путешествия');
  });
});
