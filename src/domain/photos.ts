import { APP_CONFIG } from '../config/constants';
import type { VkPhoto } from './types';

const THUMB_PREFS_STANDARD = ['p', 'o', 'm', 's'] as const;
const THUMB_PREFS_HIDPI = ['q', 'p', 'o', 'm', 's'] as const;
const FULL_PREFS = ['w', 'z', 'y', 'x', 'r', 'q', 'p'] as const;

export function photoCanonicalKey(photo: Pick<VkPhoto, 'owner_id' | 'id'>): string {
  return `${photo.owner_id}_${photo.id}`;
}

function pickSizeUrl(photo: VkPhoto, prefs: readonly string[]): string {
  if (!photo.sizes || photo.sizes.length === 0) {
    return APP_CONFIG.FALLBACK_THUMB_URL;
  }

  for (const pref of prefs) {
    const match = photo.sizes.find((s) => s.type === pref && s.url);
    if (match) return match.url;
  }

  // Fallback to largest available by area
  let best = photo.sizes[0];
  let bestArea = (best?.width ?? 0) * (best?.height ?? 0);
  for (const size of photo.sizes) {
    const area = size.width * size.height;
    if (area > bestArea) {
      best = size;
      bestArea = area;
    }
  }
  return best?.url || APP_CONFIG.FALLBACK_THUMB_URL;
}

export function getPhotoThumbUrl(photo: VkPhoto, preferHiDpi = false): string {
  return pickSizeUrl(photo, preferHiDpi ? THUMB_PREFS_HIDPI : THUMB_PREFS_STANDARD);
}

/**
 * Returns an ordered, deduplicated list of candidate thumbnail URLs from preferred
 * sizes down to fallbacks so `PhotoCard` can cleanly retry/fall back on image error.
 */
export function getThumbnailCandidateUrls(photo: VkPhoto, preferHiDpi = false): string[] {
  if (!photo.sizes || photo.sizes.length === 0) {
    return [];
  }
  const prefs: readonly string[] = preferHiDpi ? THUMB_PREFS_HIDPI : THUMB_PREFS_STANDARD;
  const seen = new Set<string>();
  const urls: string[] = [];

  for (const pref of prefs) {
    const match = photo.sizes.find((s) => s.type === pref && s.url);
    if (match && !seen.has(match.url)) {
      seen.add(match.url);
      urls.push(match.url);
    }
  }

  // Append remaining sizes ordered by area descending as secondary fallbacks
  const remaining = [...photo.sizes]
    .filter((s) => Boolean(s.url) && !seen.has(s.url))
    .sort((a, b) => b.width * b.height - a.width * a.height);
  for (const s of remaining) {
    seen.add(s.url);
    urls.push(s.url);
  }

  return urls;
}

export function getPhotoFullUrl(photo: VkPhoto): string {
  return pickSizeUrl(photo, FULL_PREFS);
}

export function getPhotoMaxResolution(photo: VkPhoto): { width: number; height: number } {
  let width = 0;
  let height = 0;
  let bestArea = 0;
  for (const size of photo.sizes) {
    const area = size.width * size.height;
    if (area >= bestArea) {
      bestArea = area;
      width = size.width;
      height = size.height;
    }
  }
  return { width, height };
}

export function getOriginalPhotoUrl(photo: Pick<VkPhoto, 'owner_id' | 'id'>): string {
  return `https://vk.ru/photo${photo.owner_id}_${photo.id}`;
}

export function formatPhotoDate(unixSeconds: number): string {
  if (!Number.isFinite(unixSeconds) || unixSeconds <= 0) return '';
  const d = new Date(unixSeconds * 1000);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}.${pad(d.getMonth() + 1)}.${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}

export interface PaginatedResult<T> {
  items: T[];
  page: number;
  totalPages: number;
  startIndex: number;
}

export function paginatePhotos(
  photos: VkPhoto[],
  requestedPage: number,
  perPage: number = APP_CONFIG.PHOTOS_PER_PAGE,
): PaginatedResult<VkPhoto> {
  const safePerPage = Math.max(1, perPage);
  const totalPages = Math.max(1, Math.ceil(photos.length / safePerPage));
  const page = Math.max(1, Math.min(totalPages, Math.floor(requestedPage)));
  const startIndex = (page - 1) * safePerPage;
  return {
    items: photos.slice(startIndex, startIndex + safePerPage),
    page,
    totalPages,
    startIndex,
  };
}
