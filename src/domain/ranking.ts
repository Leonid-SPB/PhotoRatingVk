import { ENGAGEMENT_WEIGHTS } from '../config/constants';
import type { PostScanFilter, RankingMetric, TopNLimit, VkPhoto } from './types';
import { photoCanonicalKey } from './photos';

export function getPhotoScore(photo: VkPhoto, metric: RankingMetric): number {
  switch (metric) {
    case 'likes':
      return photo.likes.count;
    case 'comments':
      return photo.comments.count;
    case 'reposts':
      return photo.reposts.count;
    case 'engagement':
      return (
        photo.likes.count * ENGAGEMENT_WEIGHTS.LIKES +
        photo.comments.count * ENGAGEMENT_WEIGHTS.COMMENTS +
        photo.reposts.count * ENGAGEMENT_WEIGHTS.REPOSTS
      );
    case 'date':
      return photo.date;
  }
}

export function dateStringToStartTs(isoDate: string | null): number {
  if (!isoDate) return 0;
  const parts = isoDate.split('-').map((p) => Number.parseInt(p, 10));
  const [y, m, d] = parts;
  if (!y || !m || !d) return 0;
  return Math.floor(Date.UTC(y, m - 1, d, 0, 0, 0) / 1000);
}

export function dateStringToEndTs(isoDate: string | null): number {
  if (!isoDate) return 0;
  const parts = isoDate.split('-').map((p) => Number.parseInt(p, 10));
  const [y, m, d] = parts;
  if (!y || !m || !d) return 0;
  return Math.floor(Date.UTC(y, m - 1, d, 23, 59, 59) / 1000);
}

export function comparePhotosByMetric(
  a: VkPhoto,
  b: VkPhoto,
  metric: RankingMetric,
  reverse = false,
): number {
  const dir = reverse ? -1 : 1;
  const diff = getPhotoScore(b, metric) - getPhotoScore(a, metric);
  if (diff !== 0) return diff * dir;

  const likesDiff = b.likes.count - a.likes.count;
  if (likesDiff !== 0) return likesDiff * dir;

  const dateDiff = b.date - a.date;
  if (dateDiff !== 0) return dateDiff * dir;

  return (b.id - a.id) * dir;
}

export function deduplicatePhotos(photos: VkPhoto[]): VkPhoto[] {
  const seen = new Set<string>();
  const unique: VkPhoto[] = [];
  for (const photo of photos) {
    const key = photoCanonicalKey(photo);
    if (seen.has(key)) continue;
    seen.add(key);
    unique.push(photo);
  }
  return unique;
}

export function rankAndTrimPhotos(
  photos: VkPhoto[],
  metric: RankingMetric,
  topN: TopNLimit,
  reverse = false,
): VkPhoto[] {
  const sorted = [...photos].sort((a, b) => comparePhotosByMetric(a, b, metric, reverse));
  if (topN === 'all') {
    return sorted;
  }
  return sorted.slice(0, topN);
}

export interface MergeScannedBatchInput {
  existing: VkPhoto[];
  seenKeys: Set<string>;
  incoming: VkPhoto[];
  metric: RankingMetric;
  topN: TopNLimit;
  currentMinScore: number;
}

export interface MergeScannedBatchResult {
  photos: VkPhoto[];
  nextMinScore: number;
  addedUniqueCount: number;
  pruned: boolean;
}

/**
 * Deduplicates an incoming scanned batch against `seenKeys`, merges into the running
 * Top-N (or unbounded) ranked collection, and raises `nextMinScore` when bounded Top-N
 * is saturated so subsequent VKScript `execute` batches prune lower-scoring photos server-side.
 */
export function mergeScannedBatch(input: MergeScannedBatchInput): MergeScannedBatchResult {
  const { existing, seenKeys, incoming, metric, topN } = input;
  const baseMinScore = metric === 'date' ? 0 : 1;
  let nextMinScore = Math.max(baseMinScore, input.currentMinScore);
  let addedUniqueCount = 0;

  const combined = [...existing];
  for (const photo of incoming) {
    const key = photoCanonicalKey(photo);
    if (seenKeys.has(key)) continue;
    seenKeys.add(key);
    if (metric !== 'date' && getPhotoScore(photo, metric) <= 0) continue;
    combined.push(photo);
    addedUniqueCount += 1;
  }

  const ranked = [...combined].sort((a, b) => comparePhotosByMetric(a, b, metric));
  let pruned = false;
  let finalPhotos = ranked;

  if (topN !== 'all' && ranked.length > topN) {
    finalPhotos = ranked.slice(0, topN);
    pruned = true;
  }

  if (topN !== 'all' && finalPhotos.length >= topN) {
    const boundaryPhoto = finalPhotos[topN - 1];
    if (boundaryPhoto) {
      nextMinScore = Math.max(nextMinScore, getPhotoScore(boundaryPhoto, metric));
    }
  }

  return {
    photos: finalPhotos,
    nextMinScore,
    addedUniqueCount,
    pruned,
  };
}

export function applyPostScanFilters(photos: VkPhoto[], filter: PostScanFilter): VkPhoto[] {
  const fromTs = dateStringToStartTs(filter.dateFrom);
  const toTs = dateStringToEndTs(filter.dateTo);
  const query = filter.textQuery.trim().toLowerCase();

  return photos.filter((photo) => {
    if (filter.minLikes !== null && photo.likes.count < filter.minLikes) return false;
    if (filter.minComments !== null && photo.comments.count < filter.minComments) return false;
    if (filter.minReposts !== null && photo.reposts.count < filter.minReposts) return false;
    if (
      filter.minEngagement !== null &&
      getPhotoScore(photo, 'engagement') < filter.minEngagement
    ) {
      return false;
    }
    if (fromTs > 0 && photo.date < fromTs) return false;
    if (toTs > 0 && photo.date > toTs) return false;
    if (filter.albumId !== null && photo.album_id !== filter.albumId) return false;
    if (query.length > 0 && !photo.text.toLowerCase().includes(query)) return false;
    return true;
  });
}

export function countActivePostScanFilters(filter: PostScanFilter): number {
  let count = 0;
  if (filter.minLikes !== null && filter.minLikes > 0) count += 1;
  if (filter.minComments !== null && filter.minComments > 0) count += 1;
  if (filter.minReposts !== null && filter.minReposts > 0) count += 1;
  if (filter.minEngagement !== null && filter.minEngagement > 0) count += 1;
  if (filter.dateFrom) count += 1;
  if (filter.dateTo) count += 1;
  if (filter.textQuery.trim().length > 0) count += 1;
  if (filter.albumId !== null) count += 1;
  return count;
}

export interface ResultAlbumFacet {
  albumId: number;
  title: string;
  count: number;
}

export function getAvailableAlbumsFromPhotos(
  photos: VkPhoto[],
  albumTitleMap: Record<number, string>,
): ResultAlbumFacet[] {
  const counts = new Map<number, number>();
  for (const photo of photos) {
    counts.set(photo.album_id, (counts.get(photo.album_id) ?? 0) + 1);
  }
  return Array.from(counts.entries())
    .map(([albumId, count]) => ({
      albumId,
      title: albumTitleMap[albumId] ?? `#${albumId}`,
      count,
    }))
    .sort((a, b) => b.count - a.count || a.title.localeCompare(b.title));
}
