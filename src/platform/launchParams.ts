import { APP_CONFIG } from '../config/constants';
import type { RankingMetric } from '../domain/types';

export type VkPlatform =
  | 'desktop_web'
  | 'mobile_web'
  | 'mobile_iphone'
  | 'mobile_android'
  | 'mobile_ipad'
  | 'mobile_iphone_messenger'
  | 'mobile_android_messenger'
  | 'unknown';

export interface DeepLinkParams {
  uidGid: string | null;
  albumId: 'all' | number | null;
  sort: RankingMetric | null;
  dateFrom: string | null;
  dateTo: string | null;
}

export interface LaunchParams {
  vkUserId: number | null;
  vkAppId: number | null;
  vkPlatform: VkPlatform;
  vkLanguage: string | null;
  isFavorite: boolean;
  isMockForced: boolean;
  isEmbeddedInVk: boolean;
  deepLink: DeepLinkParams;
}

const KNOWN_PLATFORMS = new Set<string>([
  'desktop_web',
  'mobile_web',
  'mobile_iphone',
  'mobile_android',
  'mobile_ipad',
  'mobile_iphone_messenger',
  'mobile_android_messenger',
]);

const KNOWN_METRICS = new Set<RankingMetric>([
  'likes',
  'comments',
  'reposts',
  'engagement',
  'date',
]);

const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function parsePositiveInt(raw: string | null): number | null {
  if (!raw || !/^\d+$/.test(raw.trim())) {
    return null;
  }
  const value = Number.parseInt(raw, 10);
  return Number.isSafeInteger(value) && value > 0 ? value : null;
}

function sanitizeUidGid(raw: string | null): string | null {
  if (!raw) return null;
  const cleaned = raw.trim().replace(/[^0-9a-zA-Z_.-]/g, '');
  return cleaned.length > 0 && cleaned.length <= 64 ? cleaned : null;
}

function parseAlbumIdParam(raw: string | null): 'all' | number | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (trimmed === '0' || trimmed.toLowerCase() === 'all') {
    return 'all';
  }
  if (/^-?\d+$/.test(trimmed)) {
    const parsed = Number.parseInt(trimmed, 10);
    return Number.isSafeInteger(parsed) ? parsed : null;
  }
  return null;
}

function parseIsoDate(raw: string | null): string | null {
  if (!raw) return null;
  const trimmed = raw.trim();
  if (!ISO_DATE_RE.test(trimmed)) return null;
  const [y, m, d] = trimmed.split('-').map((n) => Number.parseInt(n, 10));
  if (!y || !m || !d || m < 1 || m > 12 || d < 1 || d > 31) return null;
  const check = new Date(Date.UTC(y, m - 1, d));
  if (
    check.getUTCFullYear() !== y ||
    check.getUTCMonth() !== m - 1 ||
    check.getUTCDate() !== d
  ) {
    return null;
  }
  return trimmed;
}

export function parseDeepLinkHash(hash: string = window.location.hash): DeepLinkParams {
  const normalized = hash.replace(/^#/, '').replace(/^\?/, '').trim();
  if (!normalized) {
    return {
      uidGid: null,
      albumId: null,
      sort: null,
      dateFrom: null,
      dateTo: null,
    };
  }

  const params = new URLSearchParams(normalized);
  const uidGid = sanitizeUidGid(params.get('uidGid'));
  const albumId = parseAlbumIdParam(params.get('albumId'));
  const rawSort = params.get('sort')?.trim().toLowerCase() ?? '';
  const sort = KNOWN_METRICS.has(rawSort as RankingMetric) ? (rawSort as RankingMetric) : null;
  const dateFrom = parseIsoDate(params.get('from'));
  const dateTo = parseIsoDate(params.get('to'));

  return {
    uidGid,
    albumId,
    sort,
    dateFrom,
    dateTo,
  };
}

export interface BuildDeepLinkInput {
  uidGid: string;
  albumId: 'all' | number;
  sort?: RankingMetric;
  dateFrom?: string | null;
  dateTo?: string | null;
}

export function buildDeepLinkHash(input: BuildDeepLinkInput): string {
  const params = new URLSearchParams();
  params.set('uidGid', input.uidGid);
  params.set('albumId', input.albumId === 'all' ? '0' : String(input.albumId));
  if (input.sort && input.sort !== 'engagement') {
    params.set('sort', input.sort);
  }
  if (input.dateFrom && ISO_DATE_RE.test(input.dateFrom)) {
    params.set('from', input.dateFrom);
  }
  if (input.dateTo && ISO_DATE_RE.test(input.dateTo)) {
    params.set('to', input.dateTo);
  }
  return params.toString();
}

export function buildDeepLinkUrl(
  input: BuildDeepLinkInput,
  baseAppUrl: string = APP_CONFIG.APP_URL,
): string {
  return `${baseAppUrl}#${buildDeepLinkHash(input)}`;
}

export function parseLaunchParams(
  search: string = window.location.search,
  hash: string = window.location.hash,
): LaunchParams {
  const params = new URLSearchParams(search);
  const vkUserId = parsePositiveInt(params.get('vk_user_id'));
  const vkAppId = parsePositiveInt(params.get('vk_app_id'));
  const rawPlatform = params.get('vk_platform')?.trim() ?? '';
  const vkPlatform: VkPlatform = KNOWN_PLATFORMS.has(rawPlatform)
    ? (rawPlatform as VkPlatform)
    : 'unknown';
  const rawLang = params.get('vk_language')?.trim() ?? '';
  const vkLanguage = /^[a-zA-Z]{2,5}([-_][a-zA-Z]{2,5})?$/.test(rawLang) ? rawLang : null;
  const isFavorite = params.get('vk_is_favorite') === '1';
  const isMockForced = params.get('mock') === '1';
  const isEmbeddedInVk = vkUserId !== null || vkAppId !== null || vkPlatform !== 'unknown';
  const deepLink = parseDeepLinkHash(hash);

  return {
    vkUserId,
    vkAppId,
    vkPlatform,
    vkLanguage,
    isFavorite,
    isMockForced,
    isEmbeddedInVk,
    deepLink,
  };
}
