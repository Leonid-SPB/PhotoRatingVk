import { create } from 'zustand';
import { APP_CONFIG } from '../config/constants';
import { photoCanonicalKey } from '../domain/photos';
import type {
  PostScanFilter,
  PreScanFilter,
  RankingMetric,
  RatingResultSnapshot,
  RatingScanCheckpoint,
  RatingTarget,
  RecentTargetEntry,
  ServiceAlbumToggles,
  TopNLimit,
  UserPreferencesV1,
  VkAlbum,
  VkPhoto,
} from '../domain/types';
import {
  DEFAULT_POST_SCAN_FILTER,
  DEFAULT_PREFERENCES,
  DEFAULT_PRE_SCAN_FILTER,
  DEFAULT_SERVICE_ALBUMS,
} from '../storage/preferencesStore';
import type { TaskSnapshot } from '../tasks/taskEngine';

export interface GrantedScopes {
  photos: boolean;
  friends: boolean;
  groups: boolean;
}

const INITIAL_TASK_SNAPSHOT: TaskSnapshot = {
  id: null,
  type: null,
  status: 'idle',
  label: '',
  processed: 0,
  total: 0,
  ratedCount: 0,
  percent: 0,
  errorMessage: null,
  pauseReason: null,
  etaSeconds: null,
};

export function buildRatingCacheKey(params: {
  ownerId: number;
  albumId: 'all' | number;
  serviceAlbums: ServiceAlbumToggles;
  metric: RankingMetric;
  topN: TopNLimit;
  preScanFilter: PreScanFilter;
}): string {
  const svc =
    params.albumId === 'all'
      ? `${params.serviceAlbums.wall ? 1 : 0}${params.serviceAlbums.profile ? 1 : 0}${params.serviceAlbums.saved ? 1 : 0}`
      : '000';
  return [
    params.ownerId,
    params.albumId,
    svc,
    params.metric,
    params.topN,
    params.preScanFilter.dateFrom ?? '',
    params.preScanFilter.dateTo ?? '',
  ].join('|');
}

export interface RatingWorkspaceState {
  grantedScopes: GrantedScopes;
  selfTarget: RatingTarget | null;
  friends: RatingTarget[];
  communities: RatingTarget[];
  recentTargets: RecentTargetEntry[];

  activeTarget: RatingTarget | null;
  albums: VkAlbum[];
  albumsLoading: boolean;
  albumsError: string | null;
  albumsCache: Record<number, VkAlbum[]>;

  selectedAlbumId: 'all' | number;
  rankingMetric: RankingMetric;
  topN: TopNLimit;
  serviceAlbums: ServiceAlbumToggles;
  preScanFilter: PreScanFilter;

  resultSnapshot: RatingResultSnapshot | null;
  sessionCacheOrder: string[];
  sessionCache: Record<string, RatingResultSnapshot>;

  displayMetric: RankingMetric;
  reverseOrder: boolean;
  postScanFilter: PostScanFilter;
  currentPage: number;

  selectedPhotoKeys: string[];
  lastClickedIndex: number | null;

  preferences: UserPreferencesV1;
  savedCheckpoints: RatingScanCheckpoint[];
  taskSnapshot: TaskSnapshot;
  bannerError: string | null;

  // Actions
  setGrantedScopes: (scopes: GrantedScopes) => void;
  setDirectoryData: (data: {
    selfTarget?: RatingTarget | null;
    friends?: RatingTarget[];
    communities?: RatingTarget[];
    recentTargets?: RecentTargetEntry[];
  }) => void;
  setRecentTargets: (recent: RecentTargetEntry[]) => void;
  setPreferences: (prefs: UserPreferencesV1) => void;

  setActiveTarget: (target: RatingTarget | null) => void;
  setAlbumsState: (ownerId: number, albums: VkAlbum[], error?: string | null) => void;
  setAlbumsLoading: (loading: boolean) => void;

  setSelectedAlbumId: (albumId: 'all' | number) => void;
  setRankingMetric: (metric: RankingMetric) => void;
  setTopN: (topN: TopNLimit) => void;
  setServiceAlbums: (toggles: Partial<ServiceAlbumToggles>) => void;
  setPreScanFilter: (filter: Partial<PreScanFilter>) => void;

  setResultSnapshot: (snapshot: RatingResultSnapshot | null, cacheKey?: string) => void;
  getCachedResult: (cacheKey: string) => RatingResultSnapshot | null;
  clearSessionCacheForOwner: (ownerId: number) => void;

  setDisplayMetric: (metric: RankingMetric) => void;
  setReverseOrder: (reverse: boolean) => void;
  setPostScanFilter: (patch: Partial<PostScanFilter>) => void;
  resetPostScanFilter: () => void;
  setCurrentPage: (page: number) => void;

  togglePhotoSelection: (
    photo: VkPhoto,
    visiblePhotos: VkPhoto[],
    index: number,
    shiftKey: boolean,
  ) => void;
  selectTopNPhotos: (photos: VkPhoto[], count: number) => void;
  toggleSelectPage: (pagePhotos: VkPhoto[]) => void;
  toggleSelectAll: (allPhotos: VkPhoto[]) => void;
  clearSelection: () => void;

  setSavedCheckpoints: (checkpoints: RatingScanCheckpoint[]) => void;
  setTaskSnapshot: (snapshot: TaskSnapshot) => void;
  setBannerError: (msg: string | null) => void;
  resetAll: () => void;
}

function createInitialState() {
  return {
    grantedScopes: { photos: true, friends: false, groups: false },
    selfTarget: null as RatingTarget | null,
    friends: [] as RatingTarget[],
    communities: [] as RatingTarget[],
    recentTargets: [] as RecentTargetEntry[],

    activeTarget: null as RatingTarget | null,
    albums: [] as VkAlbum[],
    albumsLoading: false,
    albumsError: null as string | null,
    albumsCache: {} as Record<number, VkAlbum[]>,

    selectedAlbumId: 'all' as 'all' | number,
    rankingMetric: 'engagement' as RankingMetric,
    topN: 500 as TopNLimit,
    serviceAlbums: { ...DEFAULT_SERVICE_ALBUMS },
    preScanFilter: { ...DEFAULT_PRE_SCAN_FILTER },

    resultSnapshot: null as RatingResultSnapshot | null,
    sessionCacheOrder: [] as string[],
    sessionCache: {} as Record<string, RatingResultSnapshot>,

    displayMetric: 'engagement' as RankingMetric,
    reverseOrder: false,
    postScanFilter: { ...DEFAULT_POST_SCAN_FILTER },
    currentPage: 1,

    selectedPhotoKeys: [] as string[],
    lastClickedIndex: null as number | null,

    preferences: { ...DEFAULT_PREFERENCES },
    savedCheckpoints: [] as RatingScanCheckpoint[],
    taskSnapshot: { ...INITIAL_TASK_SNAPSHOT },
    bannerError: null as string | null,
  };
}

export const useRatingStore = create<RatingWorkspaceState>((set, get) => ({
  ...createInitialState(),

  setGrantedScopes: (grantedScopes) => set({ grantedScopes }),

  setDirectoryData: (data) =>
    set((state) => ({
      selfTarget: data.selfTarget !== undefined ? data.selfTarget : state.selfTarget,
      friends: data.friends !== undefined ? data.friends : state.friends,
      communities: data.communities !== undefined ? data.communities : state.communities,
      recentTargets: data.recentTargets !== undefined ? data.recentTargets : state.recentTargets,
    })),

  setRecentTargets: (recentTargets) => set({ recentTargets }),

  setPreferences: (preferences) =>
    set((state) => ({
      preferences,
      rankingMetric: preferences.rankingMetric,
      displayMetric: preferences.rankingMetric,
      topN: preferences.topN,
      serviceAlbums: { ...preferences.serviceAlbums },
      preScanFilter: { ...preferences.preScanFilter },
      postScanFilter: {
        ...state.postScanFilter,
        minLikes: preferences.postScanFilter.minLikes,
        minComments: preferences.postScanFilter.minComments,
        minReposts: preferences.postScanFilter.minReposts,
        minEngagement: preferences.postScanFilter.minEngagement,
      },
    })),

  setActiveTarget: (activeTarget) =>
    set((state) => {
      const cachedAlbums = activeTarget ? state.albumsCache[activeTarget.ownerId] : undefined;
      return {
        activeTarget,
        selectedAlbumId: 'all',
        albums: cachedAlbums ?? [],
        albumsError: null,
        selectedPhotoKeys: [],
        lastClickedIndex: null,
        currentPage: 1,
        postScanFilter: { ...DEFAULT_POST_SCAN_FILTER },
        bannerError: null,
      };
    }),

  setAlbumsState: (ownerId, albums, error = null) =>
    set((state) => ({
      albums: state.activeTarget?.ownerId === ownerId ? albums : state.albums,
      albumsLoading: false,
      albumsError: error,
      albumsCache: error
        ? state.albumsCache
        : {
            ...state.albumsCache,
            [ownerId]: albums,
          },
    })),

  setAlbumsLoading: (albumsLoading) => set({ albumsLoading }),

  setSelectedAlbumId: (selectedAlbumId) =>
    set({
      selectedAlbumId,
      postScanFilter: { ...DEFAULT_POST_SCAN_FILTER },
      selectedPhotoKeys: [],
      lastClickedIndex: null,
      currentPage: 1,
    }),

  setRankingMetric: (rankingMetric) =>
    set({
      rankingMetric,
      displayMetric: rankingMetric,
      currentPage: 1,
    }),

  setTopN: (topN) => set({ topN }),

  setServiceAlbums: (patch) =>
    set((state) => ({
      serviceAlbums: { ...state.serviceAlbums, ...patch },
    })),

  setPreScanFilter: (patch) =>
    set((state) => ({
      preScanFilter: { ...state.preScanFilter, ...patch },
    })),

  setResultSnapshot: (resultSnapshot, cacheKey) =>
    set((state) => {
      let sessionCache = state.sessionCache;
      let sessionCacheOrder = state.sessionCacheOrder;

      if (resultSnapshot && cacheKey && !resultSnapshot.isPartial) {
        const nextOrder = [
          cacheKey,
          ...state.sessionCacheOrder.filter((k) => k !== cacheKey),
        ];
        const nextCache: Record<string, RatingResultSnapshot> = {
          ...state.sessionCache,
          [cacheKey]: resultSnapshot,
        };
        while (nextOrder.length > APP_CONFIG.SESSION_CACHE_LIMIT) {
          const evicted = nextOrder.pop();
          if (evicted) {
            delete nextCache[evicted];
          }
        }
        sessionCache = nextCache;
        sessionCacheOrder = nextOrder;
      }

      return {
        resultSnapshot,
        displayMetric: resultSnapshot ? resultSnapshot.metric : state.displayMetric,
        reverseOrder: false,
        postScanFilter: {
          ...DEFAULT_POST_SCAN_FILTER,
          minLikes: state.preferences.postScanFilter.minLikes,
          minComments: state.preferences.postScanFilter.minComments,
          minReposts: state.preferences.postScanFilter.minReposts,
          minEngagement: state.preferences.postScanFilter.minEngagement,
        },
        selectedPhotoKeys: [],
        lastClickedIndex: null,
        currentPage: 1,
        sessionCache,
        sessionCacheOrder,
      };
    }),

  getCachedResult: (cacheKey) => {
    return get().sessionCache[cacheKey] ?? null;
  },

  clearSessionCacheForOwner: (ownerId) =>
    set((state) => {
      const prefix = `${ownerId}|`;
      const nextOrder = state.sessionCacheOrder.filter((k) => !k.startsWith(prefix));
      const nextCache: Record<string, RatingResultSnapshot> = {};
      for (const k of nextOrder) {
        const val = state.sessionCache[k];
        if (val) nextCache[k] = val;
      }
      return { sessionCache: nextCache, sessionCacheOrder: nextOrder };
    }),

  setDisplayMetric: (displayMetric) => set({ displayMetric, currentPage: 1 }),
  setReverseOrder: (reverseOrder) => set({ reverseOrder, currentPage: 1 }),

  setPostScanFilter: (patch) =>
    set((state) => ({
      postScanFilter: { ...state.postScanFilter, ...patch },
      currentPage: 1,
    })),

  resetPostScanFilter: () =>
    set({
      postScanFilter: { ...DEFAULT_POST_SCAN_FILTER },
      currentPage: 1,
    }),

  setCurrentPage: (currentPage) => set({ currentPage: Math.max(1, currentPage) }),

  togglePhotoSelection: (photo, visiblePhotos, index, shiftKey) =>
    set((state) => {
      const key = photoCanonicalKey(photo);
      const nextSet = new Set(state.selectedPhotoKeys);

      if (shiftKey && state.lastClickedIndex !== null) {
        const start = Math.min(state.lastClickedIndex, index);
        const end = Math.max(state.lastClickedIndex, index);
        const shouldSelect = !nextSet.has(key);
        for (let i = start; i <= end; i += 1) {
          const item = visiblePhotos[i];
          if (!item) continue;
          const itemKey = photoCanonicalKey(item);
          if (shouldSelect) {
            nextSet.add(itemKey);
          } else {
            nextSet.delete(itemKey);
          }
        }
      } else if (nextSet.has(key)) {
        nextSet.delete(key);
      } else {
        nextSet.add(key);
      }

      return {
        selectedPhotoKeys: Array.from(nextSet),
        lastClickedIndex: index,
      };
    }),

  selectTopNPhotos: (photos, count) =>
    set({
      selectedPhotoKeys: photos.slice(0, count).map((p) => photoCanonicalKey(p)),
      lastClickedIndex: null,
    }),

  toggleSelectPage: (pagePhotos) =>
    set((state) => {
      const nextSet = new Set(state.selectedPhotoKeys);
      const pageKeys = pagePhotos.map((p) => photoCanonicalKey(p));
      const allSelected = pageKeys.length > 0 && pageKeys.every((k) => nextSet.has(k));

      for (const k of pageKeys) {
        if (allSelected) {
          nextSet.delete(k);
        } else {
          nextSet.add(k);
        }
      }

      return {
        selectedPhotoKeys: Array.from(nextSet),
        lastClickedIndex: null,
      };
    }),

  toggleSelectAll: (allPhotos) =>
    set((state) => {
      const allKeys = allPhotos.map((p) => photoCanonicalKey(p));
      const nextSet = new Set(state.selectedPhotoKeys);
      const alreadyAll = allKeys.length > 0 && allKeys.every((k) => nextSet.has(k));
      return {
        selectedPhotoKeys: alreadyAll ? [] : allKeys,
        lastClickedIndex: null,
      };
    }),

  clearSelection: () => set({ selectedPhotoKeys: [], lastClickedIndex: null }),

  setSavedCheckpoints: (savedCheckpoints) => set({ savedCheckpoints }),
  setTaskSnapshot: (taskSnapshot) => set({ taskSnapshot }),
  setBannerError: (bannerError) => set({ bannerError }),

  resetAll: () => set(createInitialState()),
}));
