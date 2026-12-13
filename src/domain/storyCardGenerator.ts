import { APP_CONFIG } from '../config/constants';
import { getPhotoFullUrl } from './photos';
import { getPhotoScore } from './ranking';
import type { PreScanFilter, RankingMetric, RatingTarget, VkPhoto } from './types';
import type { AppLanguage } from '../i18n/detect';
import type { AppearanceType, StoryBoxParams } from '../platform/vkBridge';

const STORY_WIDTH = 1080;
const STORY_HEIGHT = 1920;

export interface BuildStoryCardInput {
  target: RatingTarget;
  albumId?: 'all' | number;
  albumTitle: string;
  metric: RankingMetric;
  preScanFilter: PreScanFilter;
  photos: VkPhoto[];
  deepLinkUrl: string;
  lang: AppLanguage;
  appearance: AppearanceType;
  startRank?: number;
  photoRanks?: number[];
  preserveSelectionCount?: boolean;
  loadImageFn?: (url: string) => Promise<CanvasImageSource>;
}

export interface BuiltStoryPayload {
  mode: 'canvas_card' | 'url_fallback';
  params: StoryBoxParams;
  photoCount: number;
}

export function pickStoryCollagePhotos(
  photos: VkPhoto[],
  preserveSelectionCount = false,
): VkPhoto[] {
  if (preserveSelectionCount) {
    return photos.slice(0, APP_CONFIG.STORY_MAX_COLLAGE_PHOTOS);
  }
  if (photos.length <= 1) return photos.slice(0, 1);
  if (photos.length <= 5) return photos.slice(0, Math.min(4, photos.length));
  if (photos.length <= 8) return photos.slice(0, 6);
  return photos.slice(0, APP_CONFIG.STORY_MAX_COLLAGE_PHOTOS);
}

function getMetricCaptionLabel(
  metric: Exclude<RankingMetric, 'date'>,
  lang: AppLanguage,
): string {
  if (lang === 'en') {
    switch (metric) {
      case 'engagement':
        return 'by engagement';
      case 'likes':
        return 'by likes';
      case 'comments':
        return 'by comments';
      case 'reposts':
        return 'by reposts';
    }
  }
  switch (metric) {
    case 'engagement':
      return 'по вовлечённости';
    case 'likes':
      return 'по лайкам';
    case 'comments':
      return 'по комментариям';
    case 'reposts':
      return 'по репостам';
  }
}

export function formatStoryDateRange(
  preScanFilter: PreScanFilter,
  lang: AppLanguage,
  now: Date = new Date(),
): string | null {
  const { dateFrom, dateTo } = preScanFilter;
  if (!dateFrom && !dateTo) {
    return null;
  }

  const currentYear = now.getFullYear();
  if (dateFrom && dateTo) {
    const fullYearMatch = /^(\d{4})-01-01$/.exec(dateFrom);
    if (fullYearMatch?.[1] && dateTo === `${fullYearMatch[1]}-12-31`) {
      const year = Number.parseInt(fullYearMatch[1], 10);
      if (year === currentYear) {
        return lang === 'en' ? 'this year' : 'за этот год';
      }
      if (year === currentYear - 1) {
        return lang === 'en' ? 'last year' : 'за прошлый год';
      }
      return lang === 'en' ? String(year) : `за ${year} год`;
    }

    const fromMs = Date.parse(`${dateFrom}T00:00:00Z`);
    const toMs = Date.parse(`${dateTo}T00:00:00Z`);
    const todayUtc = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
    if (Number.isFinite(fromMs) && Number.isFinite(toMs)) {
      const spanDays = Math.round((toMs - fromMs) / 86400000);
      const daysFromToday = Math.abs(Math.round((todayUtc - toMs) / 86400000));
      if (spanDays >= 28 && spanDays <= 32 && daysFromToday <= 1) {
        return lang === 'en' ? 'last 30 days' : 'за 30 дней';
      }
    }
  }

  return `${dateFrom ?? '…'} — ${dateTo ?? '…'}`;
}

export function buildStoryCaption(params: {
  albumId?: 'all' | number;
  albumTitle?: string;
  metric: RankingMetric;
  preScanFilter: PreScanFilter;
  lang: AppLanguage;
  now?: Date;
}): string {
  const parts: string[] =
    params.metric === 'date'
      ? [params.lang === 'en' ? 'Latest photos' : 'Последние фото']
      : [
          params.lang === 'en' ? 'Best photos' : 'Лучшие фото',
          getMetricCaptionLabel(params.metric, params.lang),
        ];

  const dateLabel = formatStoryDateRange(params.preScanFilter, params.lang, params.now);
  if (dateLabel) {
    parts.push(dateLabel);
  }

  const trimmedAlbum = params.albumTitle?.trim() ?? '';
  if (params.albumId !== undefined && params.albumId !== 'all' && trimmedAlbum.length > 0) {
    parts.push(trimmedAlbum);
  }

  return parts.join(' · ');
}

function formatMetricPill(photo: VkPhoto, metric: RankingMetric): string {
  const score = getPhotoScore(photo, metric);
  switch (metric) {
    case 'likes':
      return `❤ ${score}`;
    case 'comments':
      return `💬 ${score}`;
    case 'reposts':
      return `📢 ${score}`;
    case 'engagement':
      return `⚡ ${score}`;
    case 'date': {
      if (!score) return '';
      const d = new Date(score * 1000);
      const pad = (n: number) => String(n).padStart(2, '0');
      return `${d.getFullYear()}.${pad(d.getMonth() + 1)}.${pad(d.getDate())}`;
    }
  }
}

async function defaultLoadCorsImage(url: string): Promise<CanvasImageSource> {
  if (typeof fetch !== 'undefined' && typeof createImageBitmap === 'function') {
    try {
      const resp = await fetch(url, { mode: 'cors', credentials: 'omit' });
      if (resp.ok) {
        const blob = await resp.blob();
        return await createImageBitmap(blob);
      }
    } catch {
      // Fall through to HTMLImageElement
    }
  }

  return new Promise<HTMLImageElement>((resolve, reject) => {
    if (typeof Image === 'undefined') {
      reject(new Error('Image constructor unavailable'));
      return;
    }
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`Failed to load CORS image: ${url}`));
    img.src = url;
  });
}

function getSourceDimensions(src: CanvasImageSource): { w: number; h: number } {
  const anySrc = src as {
    naturalWidth?: number;
    naturalHeight?: number;
    width?: number;
    height?: number;
  };
  return {
    w: anySrc.naturalWidth || anySrc.width || 1,
    h: anySrc.naturalHeight || anySrc.height || 1,
  };
}

function drawRoundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.quadraticCurveTo(x + w, y + h, x + w - radius, y + h);
  ctx.lineTo(x + radius, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - radius);
  ctx.lineTo(x, y + radius);
  ctx.quadraticCurveTo(x, y, x + radius, y);
  ctx.closePath();
}

function drawCoverImage(
  ctx: CanvasRenderingContext2D,
  img: CanvasImageSource,
  x: number,
  y: number,
  w: number,
  h: number,
  radius: number,
): void {
  const { w: sw, h: sh } = getSourceDimensions(img);
  const scale = Math.max(w / sw, h / sh);
  const dw = sw * scale;
  const dh = sh * scale;
  const dx = x + (w - dw) / 2;
  const dy = y + (h - dh) / 2;

  ctx.save();
  drawRoundedRectPath(ctx, x, y, w, h, radius);
  ctx.clip();
  ctx.drawImage(img, dx, dy, dw, dh);
  ctx.restore();
}

function truncateCanvasText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
): string {
  if (ctx.measureText(text).width <= maxWidth) return text;
  let trimmed = text;
  while (trimmed.length > 1 && ctx.measureText(`${trimmed}…`).width > maxWidth) {
    trimmed = trimmed.slice(0, -1);
  }
  return `${trimmed}…`;
}

/**
 * Generates a 1080x1920 (9:16) Story Rating Card data URL for `VKWebAppShowStoryBox`,
 * automatically falling back to passing the #1 photo's direct HTTPS URL if CORS or
 * Canvas rendering is unavailable on the host device/WebView.
 */
export async function buildStoryPayload(input: BuildStoryCardInput): Promise<BuiltStoryPayload> {
  const chosen = pickStoryCollagePhotos(input.photos, input.preserveSelectionCount);
  const hero = chosen[0];
  if (!hero) {
    throw new Error('Cannot build story without photos');
  }

  const attachment = {
    text: 'open' as const,
    type: 'url' as const,
    url: input.deepLinkUrl,
  };

  const fallbackPayload = (): BuiltStoryPayload => ({
    mode: 'url_fallback',
    photoCount: 1,
    params: {
      backgroundType: 'image',
      url: getPhotoFullUrl(hero),
      attachment,
    },
  });

  if (typeof document === 'undefined') {
    return fallbackPayload();
  }

  let canvas: HTMLCanvasElement;
  let ctx: CanvasRenderingContext2D | null;
  try {
    canvas = document.createElement('canvas');
    canvas.width = STORY_WIDTH;
    canvas.height = STORY_HEIGHT;
    ctx = canvas.getContext('2d');
  } catch {
    return fallbackPayload();
  }

  if (!ctx) {
    return fallbackPayload();
  }

  const loader = input.loadImageFn ?? defaultLoadCorsImage;
  const loadedEntries: Array<{ photo: VkPhoto; rank: number; image: CanvasImageSource }> = [];
  const baseRank = input.startRank ?? 1;

  for (let i = 0; i < chosen.length; i += 1) {
    const photo = chosen[i];
    if (!photo) continue;
    try {
      const image = await loader(getPhotoFullUrl(photo));
      const rank = input.photoRanks?.[i] ?? baseRank + i;
      loadedEntries.push({ photo, rank, image });
    } catch {
      // Skip individual CORS-failed image; fall back to direct URL if all fail
    }
  }

  let avatarImage: CanvasImageSource | null = null;
  if (input.target.avatarUrl && !input.target.avatarUrl.startsWith('data:')) {
    try {
      avatarImage = await loader(input.target.avatarUrl);
    } catch {
      // Avatar CORS failure is non-fatal
    }
  }

  if (loadedEntries.length === 0) {
    return fallbackPayload();
  }

  try {
    const isDark = input.appearance === 'dark';
    const grad = ctx.createLinearGradient(0, 0, STORY_WIDTH, STORY_HEIGHT);
    if (isDark) {
      grad.addColorStop(0, '#141B2D');
      grad.addColorStop(1, '#1E2A45');
    } else {
      grad.addColorStop(0, '#EBF3FF');
      grad.addColorStop(1, '#D6E6FF');
    }
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, STORY_WIDTH, STORY_HEIGHT);

    // Header text (with optional circular avatar)
    const titleColor = isDark ? '#FFFFFF' : '#18243E';
    const subColor = isDark ? 'rgba(255,255,255,0.75)' : 'rgba(24,36,62,0.72)';

    const avatarSize = 84;
    ctx.font = '700 50px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
    const maxTitleWidth = avatarImage ? STORY_WIDTH - 220 : STORY_WIDTH - 120;
    const heading = truncateCanvasText(ctx, input.target.title, maxTitleWidth);

    if (avatarImage) {
      const headingWidth = ctx.measureText(heading).width;
      const totalHeaderWidth = avatarSize + 22 + headingWidth;
      const startX = (STORY_WIDTH - totalHeaderWidth) / 2;
      drawCoverImage(ctx, avatarImage, startX, 108, avatarSize, avatarSize, avatarSize / 2);
      ctx.textAlign = 'left';
      ctx.fillStyle = titleColor;
      ctx.fillText(heading, startX + avatarSize + 22, 168);
    } else {
      ctx.textAlign = 'center';
      ctx.fillStyle = titleColor;
      ctx.fillText(heading, STORY_WIDTH / 2, 165);
    }

    const captionText = buildStoryCaption({
      albumId: input.albumId,
      albumTitle: input.albumTitle,
      metric: input.metric,
      preScanFilter: input.preScanFilter,
      lang: input.lang,
    });
    ctx.textAlign = 'center';
    ctx.fillStyle = subColor;
    ctx.font = '500 32px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
    const maxCaptionWidth = STORY_WIDTH - 104;
    let gridTop = 290;

    if (ctx.measureText(captionText).width <= maxCaptionWidth) {
      ctx.fillText(captionText, STORY_WIDTH / 2, 234);
    } else {
      const segments = captionText.split(' · ');
      let line1 = segments[0] ?? captionText;
      let splitIdx = 1;
      while (splitIdx < segments.length) {
        const candidate = `${line1} · ${segments[splitIdx]}`;
        if (ctx.measureText(candidate).width <= maxCaptionWidth) {
          line1 = candidate;
          splitIdx += 1;
        } else {
          break;
        }
      }
      const line2 = segments.slice(splitIdx).join(' · ');
      ctx.fillText(truncateCanvasText(ctx, line1, maxCaptionWidth), STORY_WIDTH / 2, 224);
      if (line2) {
        ctx.fillText(truncateCanvasText(ctx, line2, maxCaptionWidth), STORY_WIDTH / 2, 266);
        gridTop = 312;
      }
    }

    // Collage grid area
    const padX = 56;
    const gridBottom = 1690;
    const gridW = STORY_WIDTH - padX * 2;
    const gridH = gridBottom - gridTop;
    const gap = 22;

    const count = loadedEntries.length;
    const cols = count === 1 ? 1 : count <= 6 ? 2 : 3;
    const rows = Math.ceil(count / cols);
    const cellW = (gridW - gap * (cols - 1)) / cols;
    const cellH = (gridH - gap * (rows - 1)) / rows;

    for (let idx = 0; idx < count; idx += 1) {
      const entry = loadedEntries[idx];
      if (!entry) continue;
      const col = idx % cols;
      const row = Math.floor(idx / cols);
      const x = padX + col * (cellW + gap);
      const y = gridTop + row * (cellH + gap);

      drawCoverImage(ctx, entry.image, x, y, cellW, cellH, 28);

      // Rank + metric pill
      const pill = `#${entry.rank} · ${formatMetricPill(entry.photo, input.metric)}`;
      ctx.font = '700 30px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
      const pillW = ctx.measureText(pill).width + 36;
      const pillH = 54;
      const px = x + 18;
      const py = y + 18;

      ctx.fillStyle = 'rgba(0, 0, 0, 0.7)';
      drawRoundedRectPath(ctx, px, py, pillW, pillH, 27);
      ctx.fill();

      ctx.fillStyle = '#FFFFFF';
      ctx.textAlign = 'left';
      ctx.fillText(pill, px + 18, py + 37);
    }

    // Footer watermark
    ctx.textAlign = 'center';
    ctx.fillStyle = subColor;
    ctx.font = '600 32px -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
    const brand = input.lang === 'ru' ? 'Рейтинг Фото 3.0' : 'Photo Rating 3.0';
    ctx.fillText(brand, STORY_WIDTH / 2, 1790);

    const dataUrl = canvas.toDataURL('image/jpeg', 0.92);
    if (!dataUrl || !dataUrl.startsWith('data:image/')) {
      return fallbackPayload();
    }

    return {
      mode: 'canvas_card',
      photoCount: loadedEntries.length,
      params: {
        backgroundType: 'image',
        blob: dataUrl,
        attachment,
      },
    };
  } catch {
    return fallbackPayload();
  }
}
