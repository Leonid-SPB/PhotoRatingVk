import { strToU8, zipSync, type Zippable } from 'fflate';
import { formatPhotoDate, getOriginalPhotoUrl, getPhotoFullUrl, getPhotoMaxResolution } from './photos';
import { getPhotoScore } from './ranking';
import type { AppLanguage } from '../i18n/detect';
import type { PreScanFilter, RankingMetric, RatingTarget, VkPhoto } from './types';

export function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function sanitizeFilename(name: string): string {
  const cleaned = name
    .trim()
    .replace(/[<>:"/\\|?*]+/g, '_')
    .replace(/\s+/g, '_')
    .slice(0, 64);
  return cleaned || 'vk_photo_rating';
}

export interface RatingExportContext {
  target: RatingTarget;
  albumTitle: string;
  metric: RankingMetric;
  preScanFilter: PreScanFilter;
  albumTitleMap: Record<number, string>;
  lang?: AppLanguage;
}

export function buildExportMetadataJson(
  ctx: RatingExportContext,
  photos: VkPhoto[],
): string {
  const payload = {
    exportedAt: new Date().toISOString(),
    generator: 'PhotoRatingVk 3.0',
    target: {
      ownerId: ctx.target.ownerId,
      screenName: ctx.target.screenName,
      title: ctx.target.title,
      entityType: ctx.target.entityType,
    },
    albumTitle: ctx.albumTitle,
    rankingMetric: ctx.metric,
    dateRange: ctx.preScanFilter,
    count: photos.length,
    photos: photos.map((p, idx) => ({
      rank: idx + 1,
      score: getPhotoScore(p, ctx.metric),
      id: p.id,
      owner_id: p.owner_id,
      album_id: p.album_id,
      albumTitle: ctx.albumTitleMap[p.album_id] ?? '',
      date: p.date,
      dateFormatted: formatPhotoDate(p.date),
      text: p.text,
      likes: p.likes.count,
      comments: p.comments.count,
      reposts: p.reposts.count,
      resolution: getPhotoMaxResolution(p),
      vkUrl: getOriginalPhotoUrl(p),
      imageUrl: getPhotoFullUrl(p),
    })),
  };
  return JSON.stringify(payload, null, 2);
}

export function buildExportHtmlGallery(
  ctx: RatingExportContext,
  photos: VkPhoto[],
  localFileMap?: Map<string, string>,
): string {
  const safeTarget = escapeHtml(ctx.target.title);
  const safeAlbum = escapeHtml(ctx.albumTitle);
  const period =
    ctx.preScanFilter.dateFrom || ctx.preScanFilter.dateTo
      ? ` · ${escapeHtml(ctx.preScanFilter.dateFrom ?? '…')} — ${escapeHtml(ctx.preScanFilter.dateTo ?? '…')}`
      : '';

  const itemsHtml = photos
    .map((photo, idx) => {
      const key = `${photo.owner_id}_${photo.id}`;
      const src = localFileMap?.get(key) ?? getPhotoFullUrl(photo);
      const dateStr = formatPhotoDate(photo.date);
      const safeCaption = escapeHtml(photo.text);
      const safePhotoAlbum = escapeHtml(ctx.albumTitleMap[photo.album_id] ?? '');
      const vkUrl = getOriginalPhotoUrl(photo);
      return [
        '<figure class="photo-item">',
        `  <img src="${escapeHtml(src)}" alt="${safeCaption || `Photo #${idx + 1}`}" loading="lazy" />`,
        '  <figcaption>',
        `    <div class="meta"><strong>#${idx + 1}</strong> · ❤ ${photo.likes.count} · 💬 ${photo.comments.count} · 📢 ${photo.reposts.count}${safePhotoAlbum ? ` · ${safePhotoAlbum}` : ''} · ${escapeHtml(dateStr)} · <a href="${escapeHtml(vkUrl)}" target="_blank" rel="noopener noreferrer">vk.ru</a></div>`,
        safeCaption ? `    <p class="caption">${safeCaption}</p>` : '',
        '  </figcaption>',
        '</figure>',
      ]
        .filter(Boolean)
        .join('\n');
    })
    .join('\n');

  return `<!doctype html>
<html lang="${ctx.lang === 'en' ? 'en' : 'ru'}">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${safeTarget} — ${safeAlbum} — PhotoRatingVk 3.0</title>
  <style>
    body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; margin: 0; padding: 20px; background: #f5f6f8; color: #1c2333; }
    h1 { text-align: center; margin-bottom: 6px; }
    .subtitle { text-align: center; color: #5c6678; margin-bottom: 24px; font-size: 15px; }
    .gallery { max-width: 960px; margin: 0 auto; display: flex; flex-direction: column; gap: 24px; }
    .photo-item { margin: 0; padding: 16px; background: #fff; border-radius: 12px; box-shadow: 0 2px 8px rgba(0,0,0,0.06); }
    .photo-item img { max-width: 100%; height: auto; display: block; margin: 0 auto 12px; border-radius: 6px; }
    .meta { font-size: 13px; color: #5c6678; margin-bottom: 6px; }
    .caption { margin: 0; white-space: pre-wrap; word-break: break-word; }
  </style>
</head>
<body>
  <h1>${safeTarget} (${photos.length})</h1>
  <div class="subtitle">${safeAlbum}${period} · ${escapeHtml(ctx.metric)}</div>
  <main class="gallery">
${itemsHtml}
  </main>
</body>
</html>`;
}

export interface ZipPhotoEntry {
  photo: VkPhoto;
  fileName: string;
  bytes: Uint8Array;
}

export function buildRatingZipBytes(
  ctx: RatingExportContext,
  allPhotos: VkPhoto[],
  downloadedEntries: ZipPhotoEntry[],
): Uint8Array {
  const localFileMap = new Map<string, string>();
  const zipFiles: Zippable = {};

  for (const entry of downloadedEntries) {
    const relPath = `photos/${entry.fileName}`;
    localFileMap.set(`${entry.photo.owner_id}_${entry.photo.id}`, `./${relPath}`);
    zipFiles[relPath] = [entry.bytes, { level: 0 }];
  }

  const html = buildExportHtmlGallery(ctx, allPhotos, localFileMap);
  const metadata = buildExportMetadataJson(ctx, allPhotos);
  zipFiles['index.html'] = [strToU8(html), { level: 6 }];
  zipFiles['metadata.json'] = [strToU8(metadata), { level: 6 }];

  return zipSync(zipFiles);
}

export function triggerBlobDownload(blob: Blob, filename: string): boolean {
  if (typeof document === 'undefined' || typeof URL === 'undefined' || !URL.createObjectURL) {
    return false;
  }
  const url = URL.createObjectURL(blob);
  try {
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.style.display = 'none';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    return true;
  } finally {
    setTimeout(() => URL.revokeObjectURL(url), 10000);
  }
}
