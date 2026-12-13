import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AdaptivityProvider,
  AppRoot,
  Banner,
  Button,
  ConfigProvider,
  Div,
  Footnote,
  Group,
  ModalRoot,
  Panel,
  PanelHeader,
  PanelHeaderButton,
  Placeholder,
  Snackbar,
  Spinner,
  SplitCol,
  SplitLayout,
  View,
} from '@vkontakte/vkui';
import type { PlatformType } from '@vkontakte/vkui';
import {
  Icon20ArrowDownOutline,
  Icon20ArrowUpOutline,
  Icon24GlobeOutline,
  Icon24HelpOutline,
  Icon28ErrorCircleOutline,
} from '@vkontakte/icons';
import { APP_CONFIG } from './config/constants';
import { VkApiError } from './api/errors';
import { FilterModal } from './components/controls/FilterModal';
import { ScopeAndRankingBar } from './components/controls/ScopeAndRankingBar';
import { AppFooter } from './components/help/AppFooter';
import { HelpModal } from './components/help/HelpModal';
import { WelcomeModal } from './components/help/WelcomeModal';
import { PhotoLightbox } from './components/lightbox/PhotoLightbox';
import { PaginationBar } from './components/photos/PaginationBar';
import { PhotoGrid } from './components/photos/PhotoGrid';
import { StatsAndToolbar } from './components/photos/StatsAndToolbar';
import { ActionBottomBar } from './components/sharing/ActionBottomBar';
import { TargetBar } from './components/target/TargetBar';
import { TargetPickerModal } from './components/target/TargetPickerModal';
import { ResumeCheckpointBanner } from './components/tasks/ResumeCheckpointBanner';
import { TaskProgressCard } from './components/tasks/TaskProgressCard';
import { sortAndFilterAlbums } from './domain/albums';
import { paginatePhotos, photoCanonicalKey } from './domain/photos';
import {
  applyPostScanFilters,
  getAvailableAlbumsFromPhotos,
  rankAndTrimPhotos,
} from './domain/ranking';
import { buildStoryPayload } from './domain/storyCardGenerator';
import type {
  PostScanFilter,
  PreScanFilter,
  RankingMetric,
  RatingScanCheckpoint,
  RatingTarget,
  ScanSourceKind,
  ServiceAlbumToggles,
  TopNLimit,
  VkPhoto,
} from './domain/types';
import { I18nProvider, useI18n } from './i18n';
import { detectInitialLanguage } from './i18n/detect';
import {
  detectRuntimeCapabilities,
  type RuntimeCapabilities,
} from './platform/capabilities';
import {
  buildDeepLinkHash,
  buildDeepLinkUrl,
  parseDeepLinkHash,
  parseLaunchParams,
  type LaunchParams,
} from './platform/launchParams';
import {
  computeDesktopIframeSize,
  createVkBridgeAdapter,
  type AppearanceType,
  type VkBridgeAdapter,
} from './platform/vkBridge';
import { createAppRuntime, type AppRuntime } from './services/runtime';
import { buildRatingCacheKey, useRatingStore } from './store/useRatingStore';
import { runExportTask } from './tasks/runners/exportRunner';
import {
  buildPartialResultFromCheckpoint,
  runRatingScan,
} from './tasks/runners/ratingScanRunner';

export interface AppProps {
  launchParams?: LaunchParams;
  bridge?: VkBridgeAdapter;
}

function resolveVkuiPlatform(vkPlatform: LaunchParams['vkPlatform']): PlatformType {
  if (vkPlatform === 'desktop_web' || vkPlatform === 'unknown') {
    return 'vkcom';
  }
  if (
    vkPlatform === 'mobile_iphone' ||
    vkPlatform === 'mobile_ipad' ||
    vkPlatform === 'mobile_iphone_messenger'
  ) {
    return 'ios';
  }
  return 'android';
}

function isUserCancelledBridgeError(err: unknown): boolean {
  if (!err || typeof err !== 'object') {
    return false;
  }
  const obj = err as {
    error_code?: number;
    error_reason?: string;
    message?: string;
    error_data?: { error_code?: number; error_reason?: string };
  };
  const code = obj.error_data?.error_code ?? obj.error_code;
  if (code === 4) {
    return true;
  }
  const reason = `${obj.error_data?.error_reason ?? ''} ${obj.error_reason ?? ''} ${obj.message ?? ''}`;
  return /user denied|cancel/i.test(reason);
}

type InitStage = 'connect' | 'directory' | 'albums';

type InitState =
  | { status: 'loading'; stage?: InitStage }
  | { status: 'ready' }
  | { status: 'error'; message: string };

type ActiveModalId = 'target_picker' | 'filters' | 'help' | 'welcome' | null;

interface BridgeEngagementCaps {
  canFavorite: boolean;
  canRecommend: boolean;
  canShare: boolean;
}

interface WorkspaceProps {
  bridge: VkBridgeAdapter;
  launchParams: LaunchParams;
  capabilities: RuntimeCapabilities;
  vkuiPlatform: PlatformType;
  engagementCaps: BridgeEngagementCaps;
  appearance: AppearanceType;
  runtime: AppRuntime | null;
  initState: InitState;
  onRetryInit: () => void;
  onGrantScope: (scope: 'friends' | 'groups') => Promise<void>;
}

function PhotoRatingWorkspace({
  bridge,
  launchParams,
  capabilities,
  vkuiPlatform,
  engagementCaps,
  appearance,
  runtime,
  initState,
  onRetryInit,
  onGrantScope,
}: WorkspaceProps) {
  const isMobile = vkuiPlatform !== 'vkcom';
  const isAndroid =
    launchParams.vkPlatform === 'mobile_android' ||
    launchParams.vkPlatform === 'mobile_android_messenger';
  const { t, language, setLanguage, toggleLanguage } = useI18n();
  const [activeModal, setActiveModal] = useState<ActiveModalId>(null);
  const [favoriteAdded, setFavoriteAdded] = useState(launchParams.isFavorite);
  const [lightboxState, setLightboxState] = useState<{ open: boolean; index: number }>({
    open: false,
    index: 0,
  });
  const [storyGenerating, setStoryGenerating] = useState(false);
  const [loadingPartial, setLoadingPartial] = useState(false);
  const [deepLinkLoading, setDeepLinkLoading] = useState(false);
  const [snackbarMessage, setSnackbarMessage] = useState<string | null>(null);
  const [showScrollTop, setShowScrollTop] = useState(false);
  const [savedScrollY, setSavedScrollY] = useState<number | null>(null);
  const [bottomBarHeight, setBottomBarHeight] = useState<number>(
    isAndroid ? 124 : isMobile ? 86 : 66,
  );
  const albumsAbortRef = useRef<AbortController | null>(null);
  const controlsAnchorRef = useRef<HTMLDivElement | null>(null);
  const bottomBarRef = useRef<HTMLDivElement | null>(null);
  const scrollJumpGraceUntilRef = useRef(0);
  const preferences = useRatingStore((s) => s.preferences);

  const grantedScopes = useRatingStore((s) => s.grantedScopes);
  const selfTarget = useRatingStore((s) => s.selfTarget);
  const friends = useRatingStore((s) => s.friends);
  const communities = useRatingStore((s) => s.communities);
  const recentTargets = useRatingStore((s) => s.recentTargets);
  const activeTarget = useRatingStore((s) => s.activeTarget);
  const albums = useRatingStore((s) => s.albums);
  const albumsLoading = useRatingStore((s) => s.albumsLoading);
  const selectedAlbumId = useRatingStore((s) => s.selectedAlbumId);
  const rankingMetric = useRatingStore((s) => s.rankingMetric);
  const topN = useRatingStore((s) => s.topN);
  const serviceAlbums = useRatingStore((s) => s.serviceAlbums);
  const preScanFilter = useRatingStore((s) => s.preScanFilter);
  const resultSnapshot = useRatingStore((s) => s.resultSnapshot);
  const displayMetric = useRatingStore((s) => s.displayMetric);
  const postScanFilter = useRatingStore((s) => s.postScanFilter);
  const currentPage = useRatingStore((s) => s.currentPage);
  const selectedPhotoKeys = useRatingStore((s) => s.selectedPhotoKeys);
  const savedCheckpoints = useRatingStore((s) => s.savedCheckpoints);
  const taskSnapshot = useRatingStore((s) => s.taskSnapshot);
  const bannerError = useRatingStore((s) => s.bannerError);

  const isBusy = taskSnapshot.status === 'running' || taskSnapshot.status === 'paused';

  const phaseLabelFn = useCallback(
    (source: ScanSourceKind): string => {
      switch (source) {
        case 'regular':
          return t('taskPhaseRegular');
        case 'wall':
          return t('taskPhaseWall');
        case 'profile':
          return t('taskPhaseProfile');
        case 'saved':
          return t('taskPhaseSaved');
        case 'single_album':
          return t('taskPhaseSingleAlbum');
      }
    },
    [t],
  );

  useEffect(() => {
    return () => {
      albumsAbortRef.current?.abort();
    };
  }, []);

  const loadAlbumsForTarget = useCallback(
    async (target: RatingTarget, forceRefresh = false) => {
      if (!runtime) return;
      albumsAbortRef.current?.abort();
      albumsAbortRef.current = null;

      const store = useRatingStore.getState();
      const cached = !forceRefresh ? store.albumsCache[target.ownerId] : undefined;
      if (cached) {
        store.setAlbumsState(target.ownerId, cached);
        return;
      }

      const controller = new AbortController();
      albumsAbortRef.current = controller;
      store.setAlbumsLoading(true);
      try {
        const raw = await runtime.endpoints.getAlbums(target.ownerId, {
          needSystem: true,
          ignoreAccessDenied: true,
          signal: controller.signal,
        });
        if (controller.signal.aborted) return;
        const sorted = sortAndFilterAlbums(raw, target.ownerId);
        useRatingStore.getState().setAlbumsState(target.ownerId, sorted);
      } catch (err) {
        if (
          controller.signal.aborted ||
          (err instanceof VkApiError && err.kind === 'aborted') ||
          (err instanceof Error && err.name === 'AbortError')
        ) {
          return;
        }
        const msg = err instanceof Error ? err.message : String(err);
        useRatingStore.getState().setAlbumsState(target.ownerId, [], msg);
      } finally {
        if (albumsAbortRef.current === controller) {
          albumsAbortRef.current = null;
        }
      }
    },
    [runtime],
  );

  const hydrateTargetMetadata = useCallback((rawTarget: RatingTarget): RatingTarget => {
    const store = useRatingStore.getState();
    const isSelf =
      rawTarget.isSelf === true ||
      (store.selfTarget !== null && rawTarget.ownerId === store.selfTarget.ownerId);

    const directoryMatch =
      (isSelf ? store.selfTarget : null) ??
      store.friends.find((f) => f.ownerId === rawTarget.ownerId) ??
      store.communities.find((c) => c.ownerId === rawTarget.ownerId) ??
      null;

    if (directoryMatch) {
      return {
        ...directoryMatch,
        ...rawTarget,
        firstNameGen: rawTarget.firstNameGen ?? directoryMatch.firstNameGen,
        lastNameGen: rawTarget.lastNameGen ?? directoryMatch.lastNameGen,
        isClosed: rawTarget.isClosed ?? directoryMatch.isClosed,
        canAccessClosed: rawTarget.canAccessClosed ?? directoryMatch.canAccessClosed,
        avatarUrl: rawTarget.avatarUrl ?? directoryMatch.avatarUrl,
        isSelf,
      };
    }

    return {
      ...rawTarget,
      isSelf,
    };
  }, []);

  const handleSelectTarget = useCallback(
    (rawTarget: RatingTarget) => {
      const store = useRatingStore.getState();
      const target = hydrateTargetMetadata(rawTarget);
      store.setActiveTarget(target);
      void loadAlbumsForTarget(target);

      // Refresh full metadata asynchronously if picked from Recent and missing genitive/privacy fields
      const needsMetadataRefresh =
        runtime !== null &&
        !target.isSelf &&
        ((target.entityType === 'user' &&
          target.firstNameGen === undefined &&
          target.isClosed === undefined) ||
          (target.entityType === 'community' && target.isClosed === undefined));

      if (needsMetadataRefresh && runtime) {
        const lookupPromise =
          target.entityType === 'user'
            ? runtime.endpoints.getUser(target.ownerId, {}, false)
            : runtime.endpoints.getGroupById(Math.abs(target.ownerId));
        void lookupPromise
          .then((fresh) => {
            if (!fresh) return;
            const current = useRatingStore.getState().activeTarget;
            if (current && current.ownerId === fresh.ownerId) {
              useRatingStore.setState({
                activeTarget: hydrateTargetMetadata(fresh),
              });
            }
          })
          .catch(() => undefined);
      }

      const cacheKey = buildRatingCacheKey({
        ownerId: target.ownerId,
        albumId: 'all',
        serviceAlbums: store.serviceAlbums,
        metric: store.rankingMetric,
        topN: store.topN,
        preScanFilter: store.preScanFilter,
      });
      const cached = store.getCachedResult(cacheKey);
      store.setResultSnapshot(cached);
    },
    [hydrateTargetMetadata, loadAlbumsForTarget, runtime],
  );

  const executeScan = useCallback(
    async (override?: {
      target?: RatingTarget;
      albumId?: 'all' | number;
      metric?: RankingMetric;
      topN?: TopNLimit;
      serviceAlbums?: ServiceAlbumToggles;
      preScanFilter?: PreScanFilter;
      resumeFromCheckpoint?: RatingScanCheckpoint;
    }) => {
      if (!runtime) return;
      const store = useRatingStore.getState();
      const target =
        override?.resumeFromCheckpoint?.target ?? override?.target ?? store.activeTarget;
      if (!target) return;

      const albumId =
        override?.resumeFromCheckpoint?.albumId ?? override?.albumId ?? store.selectedAlbumId;
      const metric =
        override?.resumeFromCheckpoint?.metric ?? override?.metric ?? store.rankingMetric;
      const effectiveTopN = override?.resumeFromCheckpoint?.topN ?? override?.topN ?? store.topN;
      const effectiveService =
        override?.resumeFromCheckpoint?.serviceAlbums ??
        override?.serviceAlbums ??
        store.serviceAlbums;
      const effectivePreFilter =
        override?.resumeFromCheckpoint?.preScanFilter ??
        override?.preScanFilter ??
        store.preScanFilter;

      const albumTitle =
        override?.resumeFromCheckpoint?.albumTitle ??
        (albumId === 'all'
          ? t('albumAll')
          : store.albums.find((a) => a.id === albumId)?.title ?? `#${albumId}`);

      store.setBannerError(null);

      // Persist recent target asynchronously so TaskProgressCard appears immediately on click
      void runtime.recentTargetsStore
        .record(store.recentTargets, target)
        .then((updatedRecent) => {
          useRatingStore.getState().setRecentTargets(updatedRecent);
        })
        .catch(() => undefined);

      const outcome = await runRatingScan({
        endpoints: runtime.endpoints,
        taskEngine: runtime.taskEngine,
        target,
        albumId,
        albumTitle,
        knownAlbums: useRatingStore.getState().albums,
        serviceAlbums: effectiveService,
        metric,
        topN: effectiveTopN,
        preScanFilter: effectivePreFilter,
        lang: language,
        resumeFromCheckpoint: override?.resumeFromCheckpoint,
        phaseLabelFn,
        countingLabel: t('taskPhaseCounting'),
        albumTitlesLabel: t('taskPhaseAlbumTitles'),
      });

      const remainingCheckpoints = await runtime.taskDb.listCheckpoints();
      useRatingStore.getState().setSavedCheckpoints(remainingCheckpoints);

      if (outcome.result) {
        const cacheKey = buildRatingCacheKey({
          ownerId: target.ownerId,
          albumId,
          serviceAlbums: effectiveService,
          metric,
          topN: effectiveTopN,
          preScanFilter: effectivePreFilter,
        });
        useRatingStore.getState().setResultSnapshot(outcome.result, cacheKey);
      } else if (outcome.status === 'failed' && outcome.errorMessage) {
        useRatingStore.getState().setBannerError(outcome.errorMessage);
      }
    },
    [runtime, language, phaseLabelFn, t],
  );

  // Sync VK Mini App URL hash when active target / scope / metric changes
  const publishedHashesRef = useRef<Set<string>>(new Set());
  useEffect(() => {
    if (initState.status !== 'ready' || !activeTarget) return;
    const hash = buildDeepLinkHash({
      uidGid: activeTarget.screenName,
      albumId: selectedAlbumId,
      sort: rankingMetric,
      dateFrom: preScanFilter.dateFrom,
      dateTo: preScanFilter.dateTo,
    });
    const recent = publishedHashesRef.current;
    recent.add(hash);
    if (recent.size > 24) {
      const oldest = recent.values().next().value;
      if (oldest !== undefined) recent.delete(oldest);
    }
    void bridge.setLocation(hash);
  }, [
    bridge,
    initState.status,
    activeTarget,
    selectedAlbumId,
    rankingMetric,
    preScanFilter.dateFrom,
    preScanFilter.dateTo,
  ]);

  // Subscribe to external in-session hash changes (`VKWebAppChangeHash` / `VKWebAppLocationChanged`)
  useEffect(() => {
    if (initState.status !== 'ready' || !runtime) return;
    return bridge.subscribeHashChange((rawHash) => {
      const normalized = rawHash.replace(/^#/, '').trim();
      if (!normalized || publishedHashesRef.current.has(normalized)) {
        return;
      }
      const parsed = parseDeepLinkHash(normalized);
      if (!parsed.uidGid) return;

      const canonical = buildDeepLinkHash({
        uidGid: parsed.uidGid,
        albumId: parsed.albumId ?? 'all',
        sort: parsed.sort ?? undefined,
        dateFrom: parsed.dateFrom,
        dateTo: parsed.dateTo,
      });
      if (publishedHashesRef.current.has(canonical)) {
        return;
      }

      const currentState = useRatingStore.getState();
      const sameTarget =
        currentState.activeTarget !== null &&
        currentState.activeTarget.screenName.toLowerCase() === parsed.uidGid.toLowerCase();
      const sameAlbum = currentState.selectedAlbumId === (parsed.albumId ?? 'all');
      const sameSort = parsed.sort === null || currentState.rankingMetric === parsed.sort;
      const sameDates =
        (parsed.dateFrom ?? null) === (currentState.preScanFilter.dateFrom ?? null) &&
        (parsed.dateTo ?? null) === (currentState.preScanFilter.dateTo ?? null);
      if (sameTarget && sameAlbum && sameSort && sameDates) {
        return;
      }

      setDeepLinkLoading(true);
      void runtime.endpoints
        .resolveTarget(parsed.uidGid)
        .then(async (resolved) => {
          if (!resolved) return;
          const hydrated = hydrateTargetMetadata(resolved);
          const store = useRatingStore.getState();
          store.setActiveTarget(hydrated);
          await loadAlbumsForTarget(hydrated);
          if (parsed.albumId !== null) {
            useRatingStore.getState().setSelectedAlbumId(parsed.albumId);
          }
          if (parsed.sort) {
            useRatingStore.getState().setRankingMetric(parsed.sort);
          }
          if (parsed.dateFrom || parsed.dateTo) {
            useRatingStore.getState().setPreScanFilter({
              dateFrom: parsed.dateFrom,
              dateTo: parsed.dateTo,
            });
          }
          if (!runtime.taskEngine.isBusy) {
            void executeScan({
              target: hydrated,
              albumId: parsed.albumId ?? 'all',
              metric: parsed.sort ?? useRatingStore.getState().rankingMetric,
              preScanFilter:
                parsed.dateFrom || parsed.dateTo
                  ? { dateFrom: parsed.dateFrom, dateTo: parsed.dateTo }
                  : useRatingStore.getState().preScanFilter,
            });
          }
        })
        .catch(() => undefined)
        .finally(() => {
          setDeepLinkLoading(false);
        });
    });
  }, [bridge, executeScan, hydrateTargetMetadata, initState.status, loadAlbumsForTarget, runtime]);

  const persistPrefPatch = useCallback(
    (patch: Parameters<AppRuntime['preferencesStore']['patch']>[1]) => {
      if (!runtime) return;
      const current = useRatingStore.getState().preferences;
      void runtime.preferencesStore.patch(current, patch).then((saved) => {
        useRatingStore.getState().setPreferences(saved);
      });
    },
    [runtime],
  );

  // Sync persisted manual language preference after preferences load
  const appliedPrefLangRef = useRef(false);
  useEffect(() => {
    if (initState.status !== 'ready' || appliedPrefLangRef.current) return;
    appliedPrefLangRef.current = true;
    if (preferences.language === 'ru' || preferences.language === 'en') {
      setLanguage(preferences.language);
    }
  }, [initState.status, preferences.language, setLanguage]);

  // Show WelcomeModal once on first run (skip when deep-link auto-runs)
  const welcomeCheckedRef = useRef(false);
  useEffect(() => {
    if (initState.status !== 'ready' || welcomeCheckedRef.current) return;
    welcomeCheckedRef.current = true;
    if (!preferences.welcomed && !launchParams.deepLink.uidGid) {
      setActiveModal('welcome');
    }
  }, [initState.status, preferences.welcomed, launchParams.deepLink.uidGid]);

  const handleCloseWelcome = useCallback(() => {
    setActiveModal(null);
    if (!useRatingStore.getState().preferences.welcomed) {
      persistPrefPatch({ welcomed: true });
    }
  }, [persistPrefPatch]);

  const handleToggleLanguage = useCallback(() => {
    const nextLang = language === 'ru' ? 'en' : 'ru';
    toggleLanguage();
    persistPrefPatch({ language: nextLang });
  }, [language, toggleLanguage, persistPrefPatch]);

  const handleAddToFavorites = useCallback(async () => {
    try {
      const ok = await bridge.addToFavorites();
      if (ok) {
        setFavoriteAdded(true);
        setSnackbarMessage(t('snackFavoriteAdded'));
      }
    } catch {
      // User dismissed favorites prompt
    }
  }, [bridge, t]);

  const handleRecommendApp = useCallback(async () => {
    try {
      const ok = await bridge.recommend();
      if (ok) {
        setSnackbarMessage(t('snackRecommendDone'));
        return;
      }
    } catch (err) {
      if (isUserCancelledBridgeError(err)) return;
    }

    // Fallback to VKWebAppShare if VKWebAppRecommend is unavailable (e.g., before catalog approval)
    try {
      await bridge.share(APP_CONFIG.APP_URL);
    } catch {
      // User dismissed share sheet
    }
  }, [bridge, t]);

  const handleShareApp = useCallback(async () => {
    try {
      await bridge.share(APP_CONFIG.APP_URL);
    } catch {
      // User dismissed share sheet
    }
  }, [bridge]);

  // Deep-link auto-run on initial ready state
  const deepLinkTriggeredRef = useRef(false);
  useEffect(() => {
    if (
      initState.status !== 'ready' ||
      !runtime ||
      deepLinkTriggeredRef.current ||
      !launchParams.deepLink.uidGid ||
      !activeTarget
    ) {
      return;
    }
    deepLinkTriggeredRef.current = true;
    void executeScan();
  }, [initState.status, runtime, launchParams.deepLink.uidGid, activeTarget, executeScan]);

  // Derived filtered, sorted, paginated photos
  const filteredAndSortedPhotos = useMemo(() => {
    if (!resultSnapshot) return [];
    const filtered = applyPostScanFilters(resultSnapshot.photos, postScanFilter);
    return rankAndTrimPhotos(filtered, displayMetric, 'all');
  }, [resultSnapshot, postScanFilter, displayMetric]);

  const paginated = useMemo(
    () => paginatePhotos(filteredAndSortedPhotos, currentPage, APP_CONFIG.PHOTOS_PER_PAGE),
    [filteredAndSortedPhotos, currentPage],
  );

  const selectedEntriesInOrder = useMemo(() => {
    if (selectedPhotoKeys.length === 0) return [];
    const keySet = new Set(selectedPhotoKeys);
    const entries: Array<{ photo: VkPhoto; rank: number }> = [];
    for (let i = 0; i < filteredAndSortedPhotos.length; i += 1) {
      const p = filteredAndSortedPhotos[i];
      if (p && keySet.has(photoCanonicalKey(p))) {
        entries.push({ photo: p, rank: i + 1 });
      }
    }
    return entries;
  }, [filteredAndSortedPhotos, selectedPhotoKeys]);

  const selectedPhotosInOrder = useMemo(
    () => selectedEntriesInOrder.map((e) => e.photo),
    [selectedEntriesInOrder],
  );

  const albumFacets = useMemo(() => {
    if (!resultSnapshot) return [];
    return getAvailableAlbumsFromPhotos(resultSnapshot.photos, resultSnapshot.albumTitleMap);
  }, [resultSnapshot]);

  const currentDeepLinkUrl = useMemo(() => {
    const target = resultSnapshot?.target ?? activeTarget;
    if (!target) return APP_CONFIG.APP_URL;
    return buildDeepLinkUrl({
      uidGid: target.screenName,
      albumId: resultSnapshot?.albumId ?? selectedAlbumId,
      sort: displayMetric,
      dateFrom: resultSnapshot?.preScanFilter.dateFrom ?? preScanFilter.dateFrom,
      dateTo: resultSnapshot?.preScanFilter.dateTo ?? preScanFilter.dateTo,
    });
  }, [
    resultSnapshot,
    activeTarget,
    selectedAlbumId,
    displayMetric,
    preScanFilter.dateFrom,
    preScanFilter.dateTo,
  ]);

  const handlePostScanFilterChange = useCallback(
    (patch: Partial<PostScanFilter>) => {
      const store = useRatingStore.getState();
      store.setPostScanFilter(patch);
      if (
        'minLikes' in patch ||
        'minComments' in patch ||
        'minReposts' in patch ||
        'minEngagement' in patch
      ) {
        const nextFilter = useRatingStore.getState().postScanFilter;
        persistPrefPatch({
          postScanFilter: {
            minLikes: nextFilter.minLikes,
            minComments: nextFilter.minComments,
            minReposts: nextFilter.minReposts,
            minEngagement: nextFilter.minEngagement,
          },
        });
      }
    },
    [persistPrefPatch],
  );

  const handleResetPostScanFilter = useCallback(() => {
    useRatingStore.getState().resetPostScanFilter();
    persistPrefPatch({
      postScanFilter: {
        minLikes: null,
        minComments: null,
        minReposts: null,
        minEngagement: null,
      },
    });
  }, [persistPrefPatch]);

  const handleMinThresholdChange = useCallback(
    (val: number | null) => {
      const metric = useRatingStore.getState().displayMetric;
      if (metric === 'engagement') {
        handlePostScanFilterChange({ minEngagement: val });
      } else if (metric === 'comments') {
        handlePostScanFilterChange({ minComments: val });
      } else if (metric === 'reposts') {
        handlePostScanFilterChange({ minReposts: val });
      } else {
        handlePostScanFilterChange({ minLikes: val });
      }
    },
    [handlePostScanFilterChange],
  );

  const handleOpenLightbox = useCallback((_photo: VkPhoto, pageIndex: number) => {
    setLightboxState({ open: true, index: pageIndex });
  }, []);

  const handleTogglePhotoSelect = useCallback(
    (photo: VkPhoto, pageIndex: number, shiftKey: boolean) => {
      useRatingStore
        .getState()
        .togglePhotoSelection(photo, paginated.items, pageIndex, shiftKey);
    },
    [paginated.items],
  );

  const handleShareStory = useCallback(async () => {
    if (!resultSnapshot || filteredAndSortedPhotos.length === 0) return;
    setStoryGenerating(true);
    try {
      const useExplicitSelection = selectedEntriesInOrder.length > 0;
      const storyPhotos = useExplicitSelection
        ? selectedEntriesInOrder.map((e) => e.photo)
        : filteredAndSortedPhotos;
      const storyRanks = useExplicitSelection
        ? selectedEntriesInOrder.map((e) => e.rank)
        : undefined;

      const built = await buildStoryPayload({
        target: resultSnapshot.target,
        albumId: resultSnapshot.albumId,
        albumTitle: resultSnapshot.albumTitle,
        metric: displayMetric,
        preScanFilter: resultSnapshot.preScanFilter,
        photos: storyPhotos,
        deepLinkUrl: currentDeepLinkUrl,
        lang: language,
        appearance,
        startRank: 1,
        photoRanks: storyRanks,
        preserveSelectionCount: useExplicitSelection,
      });

      await bridge.showStoryBox(built.params);
      setSnackbarMessage(
        built.mode === 'canvas_card' ? t('snackStoryOpened') : t('snackStoryFallback'),
      );
    } catch {
      setSnackbarMessage(t('snackStoryError'));
    } finally {
      setStoryGenerating(false);
    }
  }, [
    appearance,
    bridge,
    currentDeepLinkUrl,
    displayMetric,
    filteredAndSortedPhotos,
    language,
    resultSnapshot,
    selectedEntriesInOrder,
    t,
  ]);

  const handleExport = useCallback(async () => {
    if (!runtime || !resultSnapshot || filteredAndSortedPhotos.length === 0) return;
    const photosToExport =
      selectedPhotosInOrder.length > 0 ? selectedPhotosInOrder : filteredAndSortedPhotos;

    const outcome = await runExportTask({
      context: {
        target: resultSnapshot.target,
        albumTitle: resultSnapshot.albumTitle,
        metric: displayMetric,
        preScanFilter: resultSnapshot.preScanFilter,
        albumTitleMap: resultSnapshot.albumTitleMap,
        lang: language,
      },
      photos: photosToExport,
      supportsZipDownload: capabilities.supportsBlobDownload,
      taskEngine: runtime.taskEngine,
      label: t('exportTaskLabel'),
    });

    if (outcome.snapshot.status === 'aborted') return;
    if (outcome.modeUsed === 'zip') {
      setSnackbarMessage(t('snackExportZipDone'));
    } else if (outcome.modeUsed === 'html_fallback') {
      setSnackbarMessage(t('snackExportHtmlDone'));
    } else {
      setSnackbarMessage(t('snackExportUnsupported'));
    }
  }, [
    capabilities.supportsBlobDownload,
    displayMetric,
    filteredAndSortedPhotos,
    language,
    resultSnapshot,
    runtime,
    selectedPhotosInOrder,
    t,
  ]);

  const handleCopyLink = useCallback(async () => {
    const ok = await bridge.copyText(currentDeepLinkUrl);
    setSnackbarMessage(ok ? t('snackLinkCopied') : t('snackLinkCopyFailed'));
  }, [bridge, currentDeepLinkUrl, t]);

  const handleShareLink = useCallback(async () => {
    try {
      await bridge.share(currentDeepLinkUrl);
    } catch {
      // User dismissed share sheet
    }
  }, [bridge, currentDeepLinkUrl]);

  const handleShowPartialFromCheckpoint = useCallback(
    async (checkpoint: RatingScanCheckpoint) => {
      if (!runtime) return;
      setLoadingPartial(true);
      try {
        const partial = await buildPartialResultFromCheckpoint(
          checkpoint,
          runtime.endpoints,
          useRatingStore.getState().albums,
          language,
        );
        useRatingStore.getState().setActiveTarget(checkpoint.target);
        useRatingStore.getState().setResultSnapshot(partial);
        await runtime.taskDb.deleteCheckpoint(checkpoint.id);
        useRatingStore.getState().setSavedCheckpoints(await runtime.taskDb.listCheckpoints());
      } finally {
        setLoadingPartial(false);
      }
    },
    [runtime, language],
  );

  const handleDiscardCheckpoint = useCallback(
    async (checkpointId: string) => {
      if (!runtime) return;
      await runtime.taskDb.deleteCheckpoint(checkpointId);
      useRatingStore.getState().setSavedCheckpoints(await runtime.taskDb.listCheckpoints());
    },
    [runtime],
  );

  const showBottomBar = initState.status === 'ready' && filteredAndSortedPhotos.length > 0;
  const hasRatedSelection = selectedPhotosInOrder.length > 0;

  // Show the quick scroll-up button once the target/scope controls scroll above the viewport,
  // and clear the "Return" bookmark if the user manually scrolls down again.
  useEffect(() => {
    if (initState.status !== 'ready') {
      setShowScrollTop(false);
      setSavedScrollY(null);
      return;
    }

    const updateFromScroll = () => {
      const y = typeof window !== 'undefined' ? window.scrollY : 0;
      const el = controlsAnchorRef.current;
      const pastControls = el ? el.getBoundingClientRect().bottom < 0 || y > 240 : y > 240;
      setShowScrollTop(pastControls);
      if (pastControls && Date.now() > scrollJumpGraceUntilRef.current) {
        setSavedScrollY(null);
      }
    };

    let observer: IntersectionObserver | null = null;
    if (typeof IntersectionObserver !== 'undefined' && controlsAnchorRef.current) {
      observer = new IntersectionObserver(
        (entries) => {
          const entry = entries[0];
          if (!entry) return;
          const pastControls = !entry.isIntersecting && entry.boundingClientRect.top < 0;
          setShowScrollTop(pastControls);
          if (pastControls && Date.now() > scrollJumpGraceUntilRef.current) {
            setSavedScrollY(null);
          }
        },
        { threshold: 0 },
      );
      observer.observe(controlsAnchorRef.current);
    }

    window.addEventListener('scroll', updateFromScroll, { passive: true });
    return () => {
      observer?.disconnect();
      window.removeEventListener('scroll', updateFromScroll);
    };
  }, [initState.status]);

  // Clear saved scroll bookmark whenever the results view context changes
  useEffect(() => {
    setSavedScrollY(null);
  }, [
    activeTarget?.ownerId,
    selectedAlbumId,
    currentPage,
    displayMetric,
    postScanFilter,
  ]);

  // Keep footer spacing and floating Top/Return button offset synced to the actual bottom bar height
  useEffect(() => {
    if (!showBottomBar) return;
    const el = bottomBarRef.current;
    if (!el) return;

    const syncHeight = () => {
      const measured = Math.ceil(el.getBoundingClientRect().height || el.offsetHeight || 0);
      if (measured > 0) {
        setBottomBarHeight(measured);
      }
    };
    syncHeight();

    if (typeof ResizeObserver === 'undefined') {
      return undefined;
    }
    const ro = new ResizeObserver(syncHeight);
    ro.observe(el);
    return () => ro.disconnect();
  }, [showBottomBar, isMobile, isAndroid, language, hasRatedSelection]);

  const handleScrollToTop = useCallback(() => {
    const currentY = typeof window !== 'undefined' ? window.scrollY : 0;
    if (currentY > 100) {
      setSavedScrollY(currentY);
      scrollJumpGraceUntilRef.current = Date.now() + 900;
    }
    const el = controlsAnchorRef.current;
    if (el && typeof el.scrollIntoView === 'function') {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
    if (typeof window !== 'undefined' && typeof window.scrollTo === 'function') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }, []);

  const handleScrollBack = useCallback(() => {
    if (savedScrollY === null) return;
    const targetY = savedScrollY;
    setSavedScrollY(null);
    scrollJumpGraceUntilRef.current = Date.now() + 900;
    if (typeof window !== 'undefined' && typeof window.scrollTo === 'function') {
      window.scrollTo({ top: targetY, behavior: 'smooth' });
    }
  }, [savedScrollY]);

  const modal = (
    <ModalRoot activeModal={activeModal} onClose={() => setActiveModal(null)}>
      <TargetPickerModal
        id="target_picker"
        onClose={() => setActiveModal(null)}
        grantedScopes={grantedScopes}
        selfTarget={selfTarget}
        friends={friends}
        communities={communities}
        recentTargets={recentTargets}
        onSelectTarget={handleSelectTarget}
        onResolveInput={async (raw) => {
          if (!runtime) return null;
          return runtime.endpoints.resolveTarget(raw);
        }}
        onGrantScope={onGrantScope}
        onRemoveRecent={(ownerId) => {
          if (!runtime) return;
          void runtime.recentTargetsStore
            .remove(useRatingStore.getState().recentTargets, ownerId)
            .then((next) => useRatingStore.getState().setRecentTargets(next));
        }}
        onClearRecent={() => {
          if (!runtime) return;
          void runtime.recentTargetsStore
            .clear()
            .then((next) => useRatingStore.getState().setRecentTargets(next));
        }}
      />

      <FilterModal
        id="filters"
        onClose={() => setActiveModal(null)}
        filter={postScanFilter}
        albumFacets={albumFacets}
        showAlbumFacet={resultSnapshot?.albumId === 'all'}
        onChangeFilter={handlePostScanFilterChange}
        onResetFilters={handleResetPostScanFilter}
      />

      <HelpModal
        id="help"
        onClose={() => setActiveModal(null)}
        onOpenLink={(url) => bridge.openLink(url)}
      />

      <WelcomeModal
        id="welcome"
        canAddToFavorites={engagementCaps.canFavorite}
        favoriteAdded={favoriteAdded}
        onAddToFavorites={() => void handleAddToFavorites()}
        onClose={handleCloseWelcome}
        onOpenHelp={() => setActiveModal('help')}
      />
    </ModalRoot>
  );

  return (
    <>
      <SplitLayout modal={modal}>
        <SplitCol
          className={`pr-split-col${isMobile ? ' pr-split-col--mobile' : ''}`}
          autoSpaced
        >
          <View activePanel="main">
            <Panel id="main">
              <PanelHeader
                className="pr-panel-header"
                fixed={false}
                before={
                  <PanelHeaderButton
                    aria-label={t('languageToggleTitle')}
                    title={t('languageToggleTitle')}
                    onClick={handleToggleLanguage}
                  >
                    <span className="pr-header-actions pr-header-lang-inner">
                      <Icon24GlobeOutline />
                      <span>{t('languageToggle')}</span>
                    </span>
                  </PanelHeaderButton>
                }
                after={
                  <PanelHeaderButton
                    aria-label={t('helpButton')}
                    title={t('tooltipHelp')}
                    onClick={() => setActiveModal('help')}
                  >
                    <Icon24HelpOutline />
                  </PanelHeaderButton>
                }
              >
                <span className="pr-app-title">{t('appTitle')}</span>
              </PanelHeader>

              {initState.status === 'loading' && (
                <Group>
                  <Placeholder
                    icon={<Spinner size="l" />}
                    title={
                      initState.stage === 'directory'
                        ? t('loadingDirectory')
                        : initState.stage === 'albums'
                          ? t('loadingAlbums')
                          : t('loadingInit')
                    }
                  />
                </Group>
              )}

              {initState.status === 'error' && (
                <Group>
                  <Placeholder
                    icon={<Icon28ErrorCircleOutline width={56} height={56} />}
                    title={t('initErrorTitle')}
                    action={
                      <Button size="m" onClick={onRetryInit}>
                        {t('retryButton')}
                      </Button>
                    }
                  >
                    {initState.message || t('initErrorDefault')}
                  </Placeholder>
                </Group>
              )}

              {initState.status === 'ready' && (
                <>
                  {deepLinkLoading && (
                    <Group>
                      <Div className="pr-inline-status-bar" role="status" aria-live="polite">
                        <Spinner size="s" />
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <Footnote>{t('loadingTarget')}</Footnote>
                          <div className="pr-indeterminate-bar" style={{ marginTop: 4 }} />
                        </div>
                      </Div>
                    </Group>
                  )}

                  {!isBusy && savedCheckpoints.length > 0 && (
                    <ResumeCheckpointBanner
                      checkpoints={savedCheckpoints}
                      disabled={isBusy}
                      loadingPartial={loadingPartial}
                      onResume={(cp) => void executeScan({ resumeFromCheckpoint: cp })}
                      onShowPartial={(cp) => void handleShowPartialFromCheckpoint(cp)}
                      onDiscard={(id) => void handleDiscardCheckpoint(id)}
                    />
                  )}

                  {bannerError && (
                    <Group>
                      <Banner
                        title={t('taskStatusFailed')}
                        subtitle={bannerError}
                        actions={
                          <Button
                            size="s"
                            mode="secondary"
                            onClick={() => useRatingStore.getState().setBannerError(null)}
                          >
                            {t('close')}
                          </Button>
                        }
                      />
                    </Group>
                  )}

                  <div ref={controlsAnchorRef}>
                    <TargetBar
                      target={activeTarget}
                      disabled={isBusy}
                      isMobile={isMobile}
                      onOpenPicker={() => setActiveModal('target_picker')}
                    />

                    <ScopeAndRankingBar
                      target={activeTarget}
                      albums={albums}
                      albumsLoading={albumsLoading}
                      selectedAlbumId={selectedAlbumId}
                      rankingMetric={rankingMetric}
                      topN={topN}
                      serviceAlbums={serviceAlbums}
                      preScanFilter={preScanFilter}
                      busy={isBusy}
                      isAndroid={isAndroid}
                      onSelectAlbum={(aid) => {
                        const store = useRatingStore.getState();
                        store.setSelectedAlbumId(aid);
                        if (store.activeTarget) {
                          const key = buildRatingCacheKey({
                            ownerId: store.activeTarget.ownerId,
                            albumId: aid,
                            serviceAlbums: store.serviceAlbums,
                            metric: store.rankingMetric,
                            topN: store.topN,
                            preScanFilter: store.preScanFilter,
                          });
                          store.setResultSnapshot(store.getCachedResult(key));
                        }
                      }}
                      onRefreshAlbums={() => {
                        if (activeTarget) {
                          void loadAlbumsForTarget(activeTarget, true);
                        }
                      }}
                      onChangeMetric={(metric) => {
                        useRatingStore.getState().setRankingMetric(metric);
                        persistPrefPatch({ rankingMetric: metric });
                      }}
                      onChangeTopN={(nextTopN) => {
                        useRatingStore.getState().setTopN(nextTopN);
                        persistPrefPatch({ topN: nextTopN });
                      }}
                      onChangeServiceAlbums={(patch) => {
                        useRatingStore.getState().setServiceAlbums(patch);
                        persistPrefPatch({
                          serviceAlbums: {
                            ...useRatingStore.getState().serviceAlbums,
                            ...patch,
                          },
                        });
                      }}
                      onChangePreScanFilter={(patch) => {
                        useRatingStore.getState().setPreScanFilter(patch);
                        persistPrefPatch({
                          preScanFilter: {
                            ...useRatingStore.getState().preScanFilter,
                            ...patch,
                          },
                        });
                      }}
                      onBuildRating={() => void executeScan()}
                    />
                  </div>

                  <TaskProgressCard
                    snapshot={taskSnapshot}
                    isAndroid={isAndroid}
                    onPause={() => runtime?.taskEngine.pause('manual')}
                    onResume={() => runtime?.taskEngine.resume()}
                    onStopWithPartial={() => runtime?.taskEngine.stopWithPartial()}
                    onAbort={() => runtime?.taskEngine.abort()}
                  />

                  {resultSnapshot && (
                    <StatsAndToolbar
                      snapshot={resultSnapshot}
                      shownCount={filteredAndSortedPhotos.length}
                      selectedCount={selectedPhotoKeys.length}
                      displayMetric={displayMetric}
                      postScanFilter={postScanFilter}
                      busy={isBusy}
                      isAndroid={isAndroid}
                      onChangeMinThreshold={handleMinThresholdChange}
                      onChangeFilter={handlePostScanFilterChange}
                      onResetFilters={handleResetPostScanFilter}
                      onOpenFilters={() => setActiveModal('filters')}
                      onRescanGlobal={() => void executeScan({ metric: displayMetric })}
                      onSelectTop10={() =>
                        useRatingStore
                          .getState()
                          .selectTopNPhotos(
                            filteredAndSortedPhotos,
                            APP_CONFIG.QUICK_SELECT_TOP_COUNT,
                          )
                      }
                      onToggleSelectPage={() =>
                        useRatingStore.getState().toggleSelectPage(paginated.items)
                      }
                      onToggleSelectAll={() =>
                        useRatingStore.getState().toggleSelectAll(filteredAndSortedPhotos)
                      }
                      onClearSelection={() => useRatingStore.getState().clearSelection()}
                    />
                  )}

                  <PhotoGrid
                    hasResult={Boolean(resultSnapshot)}
                    totalPhotosInResult={resultSnapshot?.photos.length ?? 0}
                    pagePhotos={paginated.items}
                    startIndex={paginated.startIndex}
                    metric={displayMetric}
                    albumTitleMap={resultSnapshot?.albumTitleMap ?? {}}
                    selectedPhotoKeys={selectedPhotoKeys}
                    onOpenLightbox={handleOpenLightbox}
                    onToggleSelect={handleTogglePhotoSelect}
                    onResetFilters={handleResetPostScanFilter}
                  />

                  <PaginationBar
                    page={paginated.page}
                    totalPages={paginated.totalPages}
                    onChangePage={(p) => useRatingStore.getState().setCurrentPage(p)}
                  />

                  {filteredAndSortedPhotos.length > 0 && (showScrollTop || savedScrollY !== null) && (
                    <div
                      className="pr-scroll-top-dock"
                      style={{
                        bottom: `${bottomBarHeight + 8}px`,
                      }}
                    >
                      {showScrollTop ? (
                        <Button
                          size="s"
                          mode="secondary"
                          className="pr-scroll-top-btn"
                          aria-label={t('tooltipScrollTop')}
                          title={t('tooltipScrollTop')}
                          before={<Icon20ArrowUpOutline />}
                          onClick={handleScrollToTop}
                        >
                          {t('scrollTopBtn')}
                        </Button>
                      ) : (
                        <Button
                          size="s"
                          mode="secondary"
                          className="pr-scroll-top-btn"
                          aria-label={t('tooltipScrollBack')}
                          title={t('tooltipScrollBack')}
                          before={<Icon20ArrowDownOutline />}
                          onClick={handleScrollBack}
                        >
                          {t('scrollBackBtn')}
                        </Button>
                      )}
                    </div>
                  )}
                </>
              )}

              <Group
                className={`pr-footer-group${showBottomBar ? ' pr-footer-group--with-bar' : ''}`}
                style={showBottomBar ? { marginBottom: bottomBarHeight + 16 } : undefined}
              >
                <AppFooter
                  isMock={bridge.isMock}
                  canFavorite={engagementCaps.canFavorite}
                  canRecommend={engagementCaps.canRecommend}
                  canShare={engagementCaps.canShare}
                  favoriteAdded={favoriteAdded}
                  onAddToFavorites={() => void handleAddToFavorites()}
                  onRecommend={() => void handleRecommendApp()}
                  onShareApp={() => void handleShareApp()}
                  onOpenSupport={() => bridge.openLink(APP_CONFIG.SUPPORT_GROUP_URL)}
                />
              </Group>

              <ActionBottomBar
                visible={showBottomBar}
                filteredCount={filteredAndSortedPhotos.length}
                selectedCount={selectedPhotosInOrder.length}
                busy={isBusy}
                storyGenerating={storyGenerating}
                isMobile={isMobile}
                isAndroid={isAndroid}
                barRef={bottomBarRef}
                onShareStory={() => void handleShareStory()}
                onExport={() => void handleExport()}
                onCopyLink={() => void handleCopyLink()}
                onShareLink={() => void handleShareLink()}
              />

              {snackbarMessage && (
                <Snackbar onClosed={() => setSnackbarMessage(null)} duration={3200}>
                  {snackbarMessage}
                </Snackbar>
              )}
            </Panel>
          </View>
        </SplitCol>
      </SplitLayout>

      <PhotoLightbox
        open={lightboxState.open}
        index={lightboxState.index}
        startRank={paginated.startIndex + 1}
        photos={paginated.items}
        selectedPhotoKeys={selectedPhotoKeys}
        albumTitleMap={resultSnapshot?.albumTitleMap ?? {}}
        isAndroid={isAndroid}
        onClose={() => setLightboxState((prev) => ({ ...prev, open: false }))}
        onToggleSelect={(photo, pageIdx) => handleTogglePhotoSelect(photo, pageIdx, false)}
        onOpenOriginalLink={(url) => bridge.openLink(url)}
      />
    </>
  );
}

export function App({ launchParams: injectedParams, bridge: injectedBridge }: AppProps) {
  const launchParams = useMemo(
    () => injectedParams ?? parseLaunchParams(),
    [injectedParams],
  );
  const bridge = useMemo(
    () => injectedBridge ?? createVkBridgeAdapter(launchParams),
    [injectedBridge, launchParams],
  );
  const capabilities = useMemo(
    () => detectRuntimeCapabilities(launchParams.vkPlatform),
    [launchParams.vkPlatform],
  );
  const vkuiPlatform = useMemo(
    () => resolveVkuiPlatform(launchParams.vkPlatform),
    [launchParams.vkPlatform],
  );

  const [appearance, setAppearance] = useState<AppearanceType>('light');
  const [engagementCaps, setEngagementCaps] = useState<BridgeEngagementCaps>({
    canFavorite: false,
    canRecommend: false,
    canShare: false,
  });
  const [initState, setInitState] = useState<InitState>({ status: 'loading' });
  const [runtime, setRuntime] = useState<AppRuntime | null>(null);
  const [initAttempt, setInitAttempt] = useState(0);

  const activeScopeRef = useRef<string>(APP_CONFIG.VK_AUTH_SCOPE_FULL);

  const initialLanguage = useMemo(
    () => detectInitialLanguage(launchParams.vkLanguage),
    [launchParams.vkLanguage],
  );

  const handleRetry = useCallback(() => {
    setInitState({ status: 'loading' });
    setInitAttempt((prev) => prev + 1);
  }, []);

  const handleGrantScope = useCallback(
    async (scope: 'friends' | 'groups') => {
      if (!runtime) return;
      const store = useRatingStore.getState();
      const needed = new Set<string>(['photos']);
      if (store.grantedScopes.friends || scope === 'friends') needed.add('friends');
      if (store.grantedScopes.groups || scope === 'groups') needed.add('groups');
      const requestedScope = Array.from(needed).join(',');

      try {
        const auth = await bridge.getAuthToken(APP_CONFIG.APP_ID, requestedScope);
        activeScopeRef.current = auth.scope;
        runtime.apiClient.setAccessToken(auth.accessToken);
        const scopeParts = new Set(auth.scope.split(',').map((s) => s.trim()));
        const nextScopes = {
          photos: true,
          friends: scopeParts.has('friends'),
          groups: scopeParts.has('groups'),
        };
        store.setGrantedScopes(nextScopes);
        const uid = store.selfTarget?.ownerId ?? launchParams.vkUserId ?? 100001;
        if (scope === 'friends' && nextScopes.friends) {
          const friendsList = await runtime.endpoints.getAllFriends(uid);
          useRatingStore.getState().setDirectoryData({ friends: friendsList });
        }
        if (scope === 'groups' && nextScopes.groups) {
          const commList = await runtime.endpoints.getAllCommunities(uid);
          useRatingStore.getState().setDirectoryData({ communities: commList });
        }
      } catch {
        // User declined scope prompt
      }
    },
    [bridge, launchParams.vkUserId, runtime],
  );

  useEffect(() => {
    let cancelled = false;
    let createdRuntime: AppRuntime | null = null;
    let unsubscribeTask: (() => void) | null = null;

    const unsubscribeConfig = bridge.subscribeConfig((cfg) => {
      if (cancelled) return;
      if (cfg.appearance) {
        setAppearance(cfg.appearance);
      }
      if (launchParams.vkPlatform === 'desktop_web') {
        const size = computeDesktopIframeSize({
          viewportWidth: cfg.viewportWidth,
          viewportHeight: cfg.viewportHeight,
          screenAvailWidth: cfg.availWidth ?? window.screen?.availWidth,
          screenAvailHeight: cfg.availHeight ?? window.screen?.availHeight,
        });
        void bridge.resizeWindow(size.width, size.height);
      }
    });

    const runInit = async () => {
      try {
        await bridge.init();
        const cfg = await bridge.getConfig();
        if (cancelled) return;
        const [canFavorite, canRecommend, canShare] = await Promise.all([
          bridge.supports('VKWebAppAddToFavorites'),
          capabilities.isMobileWebView
            ? bridge.supports('VKWebAppRecommend')
            : Promise.resolve(false),
          bridge.supports('VKWebAppShare'),
        ]);
        if (cancelled) return;
        setEngagementCaps({ canFavorite, canRecommend, canShare });
        if (cfg?.appearance) {
          setAppearance(cfg.appearance);
        }
        if (launchParams.vkPlatform === 'desktop_web') {
          const size = computeDesktopIframeSize({
            viewportWidth: cfg?.viewportWidth,
            viewportHeight: cfg?.viewportHeight,
            screenAvailWidth: cfg?.availWidth ?? window.screen?.availWidth,
            screenAvailHeight: cfg?.availHeight ?? window.screen?.availHeight,
          });
          void bridge.resizeWindow(size.width, size.height);
        }

        let authResult;
        try {
          authResult = await bridge.getAuthToken(
            APP_CONFIG.APP_ID,
            APP_CONFIG.VK_AUTH_SCOPE_FULL,
          );
        } catch {
          authResult = await bridge.getAuthToken(
            APP_CONFIG.APP_ID,
            APP_CONFIG.VK_AUTH_SCOPE_MINIMAL,
          );
        }
        if (cancelled) return;

        activeScopeRef.current = authResult.scope;
        const scopeSet = new Set(authResult.scope.split(',').map((s) => s.trim()));
        const grantedScopes = {
          photos: true,
          friends: scopeSet.has('friends'),
          groups: scopeSet.has('groups'),
        };

        const rt = createAppRuntime({
          bridge,
          accessToken: authResult.accessToken,
          isMobileWebView: capabilities.isMobileWebView,
          onAuthRequired: async () => {
            try {
              const refreshed = await bridge.getAuthToken(
                APP_CONFIG.APP_ID,
                activeScopeRef.current,
              );
              return refreshed.accessToken;
            } catch {
              return null;
            }
          },
        });
        createdRuntime = rt;
        setRuntime(rt);

        const store = useRatingStore.getState();
        store.resetAll();
        store.setGrantedScopes(grantedScopes);

        unsubscribeTask = rt.taskEngine.subscribe((snap) => {
          useRatingStore.getState().setTaskSnapshot(snap);
        });

        const [prefs, recent, checkpoints] = await Promise.all([
          rt.preferencesStore.load(),
          rt.recentTargetsStore.load(),
          rt.taskDb.listCheckpoints(),
        ]);
        if (cancelled) return;

        store.setPreferences(prefs);
        store.setDirectoryData({ recentTargets: recent });
        store.setSavedCheckpoints(checkpoints);

        setInitState({ status: 'loading', stage: 'directory' });
        const currentUserId = launchParams.vkUserId ?? 100001;
        const [selfTarget, friendsList, communitiesList] = await Promise.all([
          rt.endpoints.getUser(currentUserId, {}, true).catch(() => null),
          grantedScopes.friends
            ? rt.endpoints.getAllFriends(currentUserId).catch(() => [])
            : Promise.resolve([]),
          grantedScopes.groups
            ? rt.endpoints.getAllCommunities(currentUserId).catch(() => [])
            : Promise.resolve([]),
        ]);
        if (cancelled) return;

        useRatingStore.getState().setDirectoryData({
          selfTarget,
          friends: friendsList,
          communities: communitiesList,
        });

        let initialTarget: RatingTarget | null = selfTarget;
        if (launchParams.deepLink.uidGid) {
          const resolved = await rt.endpoints
            .resolveTarget(launchParams.deepLink.uidGid)
            .catch(() => null);
          if (resolved) {
            initialTarget = {
              ...resolved,
              isSelf: selfTarget !== null && resolved.ownerId === selfTarget.ownerId,
            };
          }
        }
        if (cancelled) return;

        if (initialTarget) {
          setInitState({ status: 'loading', stage: 'albums' });
          useRatingStore.getState().setActiveTarget(initialTarget);
          const rawAlbums = await rt.endpoints
            .getAlbums(initialTarget.ownerId, { needSystem: true, ignoreAccessDenied: true })
            .catch(() => []);
          if (cancelled) return;
          const sortedAlbums = sortAndFilterAlbums(rawAlbums, initialTarget.ownerId);
          useRatingStore.getState().setAlbumsState(initialTarget.ownerId, sortedAlbums);

          if (launchParams.deepLink.albumId !== null) {
            useRatingStore.getState().setSelectedAlbumId(launchParams.deepLink.albumId);
          }
          if (launchParams.deepLink.sort) {
            useRatingStore.getState().setRankingMetric(launchParams.deepLink.sort);
          }
          if (launchParams.deepLink.dateFrom || launchParams.deepLink.dateTo) {
            useRatingStore.getState().setPreScanFilter({
              dateFrom: launchParams.deepLink.dateFrom,
              dateTo: launchParams.deepLink.dateTo,
            });
          }
        }

        setInitState({ status: 'ready' });
      } catch (err) {
        if (cancelled) return;
        const message = err instanceof Error ? err.message : String(err);
        setInitState({ status: 'error', message });
      }
    };

    void runInit();

    return () => {
      cancelled = true;
      unsubscribeConfig();
      unsubscribeTask?.();
      createdRuntime?.dispose();
    };
  }, [bridge, capabilities.isMobileWebView, launchParams, initAttempt]);

  return (
    <ConfigProvider
      colorScheme={appearance}
      platform={vkuiPlatform}
      isWebView={capabilities.isMobileWebView}
    >
      <AdaptivityProvider>
        <AppRoot>
          <I18nProvider initialLanguage={initialLanguage}>
            <PhotoRatingWorkspace
              bridge={bridge}
              launchParams={launchParams}
              capabilities={capabilities}
              vkuiPlatform={vkuiPlatform}
              engagementCaps={engagementCaps}
              appearance={appearance}
              runtime={runtime}
              initState={initState}
              onRetryInit={handleRetry}
              onGrantScope={handleGrantScope}
            />
          </I18nProvider>
        </AppRoot>
      </AdaptivityProvider>
    </ConfigProvider>
  );
}
