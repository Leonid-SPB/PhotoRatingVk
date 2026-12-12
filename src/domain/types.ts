export type RankingMetric = 'likes' | 'comments' | 'reposts' | 'engagement' | 'date';
export type TopNLimit = 100 | 500 | 1000 | 'all';
export type TargetEntityType = 'user' | 'community';
export type CommunitySubtype = 'group' | 'page' | 'event';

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
  dateFrom: string | null;
  dateTo: string | null;
  textQuery: string;
  albumId: number | null;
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
