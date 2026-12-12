import { SERVICE_ALBUM_IDS } from '../config/constants';
import type { VkAlbum, VkPhoto } from './types';
import type { AppLanguage } from '../i18n/detect';

const SERVICE_ALBUM_ORDER = new Map<number, number>([
  [SERVICE_ALBUM_IDS.WALL, 0],
  [SERVICE_ALBUM_IDS.PROFILE, 1],
  [SERVICE_ALBUM_IDS.SAVED, 2],
]);

export function getServiceAlbumFallbackTitle(albumId: number, lang: AppLanguage = 'ru'): string {
  if (albumId === SERVICE_ALBUM_IDS.WALL) {
    return lang === 'ru' ? 'Фотографии со стены' : 'Wall Photos';
  }
  if (albumId === SERVICE_ALBUM_IDS.PROFILE) {
    return lang === 'ru' ? 'Фотографии со страницы' : 'Profile Photos';
  }
  if (albumId === SERVICE_ALBUM_IDS.SAVED) {
    return lang === 'ru' ? 'Сохранённые фотографии' : 'Saved Photos';
  }
  return lang === 'ru' ? `Альбом #${albumId}` : `Album #${albumId}`;
}

/**
 * Filters and sorts VK albums for display in the Album Scope selector:
 * - Excludes Tagged (`-9000`)
 * - Excludes Saved (`-15`) for communities (`ownerId < 0`)
 * - Places service albums first in consistent order (`Wall`, `Profile`, `Saved`)
 * - Sorts regular albums alphabetically (locale-aware, case-insensitive)
 */
export function sortAndFilterAlbums(albums: VkAlbum[], ownerId: number): VkAlbum[] {
  const isCommunity = ownerId < 0;
  const service: VkAlbum[] = [];
  const regular: VkAlbum[] = [];

  for (const album of albums) {
    if (album.id === SERVICE_ALBUM_IDS.TAGGED) continue;
    if (isCommunity && album.id === SERVICE_ALBUM_IDS.SAVED) continue;
    if (album.id < 0) {
      service.push(album);
    } else {
      regular.push(album);
    }
  }

  service.sort(
    (a, b) => (SERVICE_ALBUM_ORDER.get(a.id) ?? 99) - (SERVICE_ALBUM_ORDER.get(b.id) ?? 99),
  );
  regular.sort((a, b) => a.title.localeCompare(b.title, undefined, { sensitivity: 'base' }));

  return [...service, ...regular];
}

const ALBUM_LOOKUP_CHUNK_SIZE = 100;

/**
 * Builds an `album_id -> title` map for a set of rated photos:
 * - Seeds from cached `knownAlbums` and localized service-album fallbacks
 * - Fetches only missing positive album IDs in chunks of 100
 * - Never throws if enrichment fails (gracefully falls back to `Album #ID`)
 */
export async function buildAlbumTitleMap(
  knownAlbums: VkAlbum[],
  photos: VkPhoto[],
  fetchMissingAlbums?: (albumIds: number[]) => Promise<VkAlbum[]>,
  lang: AppLanguage = 'ru',
): Promise<Record<number, string>> {
  const map: Record<number, string> = {};

  for (const album of knownAlbums) {
    map[album.id] = album.title;
  }

  const missingPositiveIds = new Set<number>();
  for (const photo of photos) {
    const id = photo.album_id;
    if (map[id]) continue;
    if (id < 0) {
      map[id] = getServiceAlbumFallbackTitle(id, lang);
    } else {
      missingPositiveIds.add(id);
    }
  }

  if (fetchMissingAlbums && missingPositiveIds.size > 0) {
    const ids = Array.from(missingPositiveIds);
    for (let i = 0; i < ids.length; i += ALBUM_LOOKUP_CHUNK_SIZE) {
      const chunk = ids.slice(i, i + ALBUM_LOOKUP_CHUNK_SIZE);
      try {
        const fetched = await fetchMissingAlbums(chunk);
        for (const album of fetched) {
          map[album.id] = album.title;
        }
      } catch {
        // Non-fatal: keep fallback titles for remaining albums
      }
    }
  }

  for (const id of missingPositiveIds) {
    if (!map[id]) {
      map[id] = getServiceAlbumFallbackTitle(id, lang);
    }
  }

  return map;
}
