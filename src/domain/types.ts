export type RankingMetric = 'likes' | 'comments' | 'reposts' | 'engagement' | 'date';
export type TopNLimit = 50 | 100 | 200 | 300 | 500 | 1000 | 5000 | 10000 | 'all';
export type TargetEntityType = 'user' | 'community';
export type CommunitySubtype = 'group' | 'page' | 'event';

export type TaskType = 'rating_scan' | 'export';
export type TaskStatus =
  | 'idle'
  | 'running'
  | 'paused'
  | 'completed'
  | 'partial'
  | 'aborted'
  | 'failed';

export type ScanSourceKind = 'regular' | 'wall' | 'profile' | 'saved' | 'single_album';

export interface RatingTarget {
  ownerId: number;
  entityType: TargetEntityType;
  communitySubtype?: CommunitySubtype;
  screenName: string;
  title: string;
  firstNameGen?: string;
  lastNameGen?: string;
  avatarUrl?: string;
  isSelf?: boolean;
  isClosed?: boolean;
  canAccessClosed?: boolean;
}

export interface RecentTargetEntry {
  ownerId: number;
  entityType: TargetEntityType;
  communitySubtype?: CommunitySubtype;
  screenName: string;
  title: string;
  avatarUrl?: string;
  lastUsedAt: number;
}

export interface ServiceAlbumToggles {
  wall: boolean;
  profile: boolean;
  saved: boolean;
}

export interface VkAlbum {
  id: number;
  owner_id: number;
  title: string;
  size: number;
  description?: string;
}

export interface VkPhotoSize {
  type: string;
  url: string;
  width: number;
  height: number;
}

export interface VkPhoto {
  id: number;
  album_id: number;
  owner_id: number;
  date: number;
  text: string;
  sizes: VkPhotoSize[];
  likes: { count: number };
  comments: { count: number };
  reposts: { count: number };
}

export interface PreScanFilter {
  dateFrom: string | null;
  dateTo: string | null;
}

export interface PostScanFilter {
  minLikes: number | null;
  minComments: number | null;
  minReposts: number | null;
  minEngagement: number | null;
  dateFrom: string | null;
  dateTo: string | null;
  textQuery: string;
  albumId: number | null;
}

export interface UserPreferencesV1 {
  version: 1;
  language: 'auto' | 'ru' | 'en';
  rankingMetric: RankingMetric;
  topN: TopNLimit;
  serviceAlbums: ServiceAlbumToggles;
  preScanFilter: PreScanFilter;
  postScanFilter: Pick<PostScanFilter, 'minLikes' | 'minComments' | 'minReposts' | 'minEngagement'>;
  welcomed: boolean;
  ratedPromptDismissed: boolean;
}

export interface ScanPhaseState {
  source: ScanSourceKind;
  albumId?: number;
  totalCount: number;
  offset: number;
  done: boolean;
}

export interface RatingScanCheckpoint {
  id: string;
  type: 'rating_scan';
  status: 'running' | 'paused' | 'failed';
  createdAt: number;
  updatedAt: number;
  target: RatingTarget;
  albumId: 'all' | number;
  albumTitle: string;
  serviceAlbums: ServiceAlbumToggles;
  metric: RankingMetric;
  topN: TopNLimit;
  preScanFilter: PreScanFilter;
  phases: ScanPhaseState[];
  totalPhotos: number;
  scannedPhotos: number;
  ratedPhotos: number;
  currentMinScore: number;
  wasServerPruned: boolean;
  collectedPhotos: VkPhoto[];
  seenPhotoKeys: string[];
}

export interface RatingResultSnapshot {
  target: RatingTarget;
  albumId: 'all' | number;
  albumTitle: string;
  serviceAlbums: ServiceAlbumToggles;
  metric: RankingMetric;
  topN: TopNLimit;
  preScanFilter: PreScanFilter;
  wasServerPruned: boolean;
  isPartial: boolean;
  totalPhotosInScope: number;
  scannedPhotosCount: number;
  ratedPhotosCount: number;
  photos: VkPhoto[];
  albumTitleMap: Record<number, string>;
  completedAt: number;
}
