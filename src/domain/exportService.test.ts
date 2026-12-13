import { describe, expect, it, vi } from 'vitest';
import { strFromU8, unzipSync } from 'fflate';
import { createMemoryTaskDb } from '../storage/taskDb';
import { TaskEngine } from '../tasks/taskEngine';
import { runExportTask } from '../tasks/runners/exportRunner';
import {
  buildExportHtmlGallery,
  buildExportMetadataJson,
  buildRatingZipBytes,
  type RatingExportContext,
} from './exportService';
import type { VkPhoto } from './types';

const SAMPLE_CTX: RatingExportContext = {
  target: { ownerId: 1, entityType: 'user', screenName: 'durov', title: 'Pavel <Durov>' },
  albumTitle: 'All albums',
  metric: 'likes',
  preScanFilter: { dateFrom: '2025-01-01', dateTo: '2025-12-31' },
  albumTitleMap: { 101: 'Trips' },
};

const SAMPLE_PHOTOS: VkPhoto[] = [
  {
    id: 501,
    album_id: 101,
    owner_id: 1,
    date: 1735689600,
    text: '<script>alert(1)</script> Hello',
    sizes: [{ type: 'y', url: 'https://vk.ru/img501.jpg', width: 1280, height: 960 }],
    likes: { count: 999 },
    comments: { count: 12 },
    reposts: { count: 4 },
  },
];

describe('exportService & exportRunner', () => {
  it('escapes HTML safely, generates PhotoRatingVk 3.0 metadata, and builds valid ZIP bytes', () => {
    const html = buildExportHtmlGallery(SAMPLE_CTX, SAMPLE_PHOTOS);
    expect(html).not.toContain('<script>');
    expect(html).toContain('&lt;script&gt;alert(1)&lt;/script&gt;');
    expect(html).toContain('PhotoRatingVk 3.0');

    const meta = JSON.parse(buildExportMetadataJson(SAMPLE_CTX, SAMPLE_PHOTOS)) as {
      generator: string;
      photos: Array<{ rank: number; likes: number }>;
    };
    expect(meta.generator).toBe('PhotoRatingVk 3.0');
    expect(meta.photos[0]?.rank).toBe(1);
    expect(meta.photos[0]?.likes).toBe(999);

    const zipBytes = buildRatingZipBytes(SAMPLE_CTX, SAMPLE_PHOTOS, [
      { photo: SAMPLE_PHOTOS[0]!, fileName: '0001_likes999_501.jpg', bytes: new Uint8Array([1, 2, 3]) },
    ]);
    const unpacked = unzipSync(zipBytes);
    expect(Object.keys(unpacked)).toContain('index.html');
    expect(Object.keys(unpacked)).toContain('metadata.json');
    expect(Object.keys(unpacked)).toContain('photos/0001_likes999_501.jpg');
    expect(strFromU8(unpacked['index.html']!)).toContain('./photos/0001_likes999_501.jpg');
  });

  it('uses ZIP mode on desktop when fetches succeed and falls back to HTML on restricted WebViews or CORS blocks', async () => {
    const engine = new TaskEngine({ taskDb: createMemoryTaskDb() });
    const downloadFn = vi.fn(() => true);

    const zipOutcome = await runExportTask({
      context: SAMPLE_CTX,
      photos: SAMPLE_PHOTOS,
      supportsZipDownload: true,
      taskEngine: engine,
      label: 'Export',
      fetchFn: vi.fn(async () => new Response(new Uint8Array([10, 20, 30]), {
        status: 200,
        headers: { 'content-type': 'image/jpeg' },
      })) as unknown as typeof fetch,
      downloadFn,
    });
    expect(zipOutcome.modeUsed).toBe('zip');
    expect(zipOutcome.downloadedCount).toBe(1);
    expect(zipOutcome.filename.endsWith('.zip')).toBe(true);

    const mobileOutcome = await runExportTask({
      context: SAMPLE_CTX,
      photos: SAMPLE_PHOTOS,
      supportsZipDownload: false,
      taskEngine: engine,
      label: 'Export',
      downloadFn,
    });
    expect(mobileOutcome.modeUsed).toBe('html_fallback');
    expect(mobileOutcome.filename.endsWith('.html')).toBe(true);
  });
});
