import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AdaptivityProvider,
  AppRoot,
  Banner,
  Button,
  ConfigProvider,
  Group,
  ModalRoot,
  Panel,
  PanelHeader,
  PanelHeaderButton,
  Placeholder,
  Spinner,
  SplitCol,
  SplitLayout,
  Subhead,
  View,
} from '@vkontakte/vkui';
import { Icon28ErrorCircleOutline } from '@vkontakte/icons';
import { APP_CONFIG } from './config/constants';
import { FilterModal } from './components/controls/FilterModal';
import { ScopeAndRankingBar } from './components/controls/ScopeAndRankingBar';
import { PaginationBar } from './components/photos/PaginationBar';
import { PhotoGrid } from './components/photos/PhotoGrid';
import { StatsAndToolbar } from './components/photos/StatsAndToolbar';
import { TargetBar } from './components/target/TargetBar';
import { TargetPickerModal } from './components/target/TargetPickerModal';
import { ResumeCheckpointBanner } from './components/tasks/ResumeCheckpointBanner';
import { TaskProgressCard } from './components/tasks/TaskProgressCard';
import { sortAndFilterAlbums } from './domain/albums';
import { getOriginalPhotoUrl, paginatePhotos } from './domain/photos';
import {
  applyPostScanFilters,
  getAvailableAlbumsFromPhotos,
  rankAndTrimPhotos,
} from './domain/ranking';
import type {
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
import { detectRuntimeCapabilities } from './platform/capabilities';
import {
  buildDeepLinkHash,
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
import {
  buildPartialResultFromCheckpoint,
  runRatingScan,
} from './tasks/runners/ratingScanRunner';

export interface AppProps {
  launchParams?: LaunchParams;
  bridge?: VkBridgeAdapter;
}

type InitState =
  | { status: 'loading' }
  | { status: 'ready' }
  | { status: 'error'; message: string };

type ActiveModalId = 'target_picker' | 'filters' | null;

interface WorkspaceProps {
  bridge: VkBridgeAdapter;
  launchParams: LaunchParams;
  runtime: AppRuntime | null;
  initState: InitState;
  onRetryInit: () => void;
  onGrantScope: (scope: 'friends' | 'groups') => Promise<void>;
}

function PhotoRatingWorkspace({
  bridge,
  launchParams,
  runtime,
  initState,
  onRetryInit,
  onGrantScope,
}: WorkspaceProps) {
  const { t, language, toggleLanguage } = useI18n();
  const [activeModal, setActiveModal] = useState<ActiveModalId>(null);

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
  const reverseOrder = useRatingStore((s) => s.reverseOrder);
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

  const loadAlbumsForTarget = useCallback(
    async (target: RatingTarget, forceRefresh = false) => {
      if (!runtime) return;
      const store = useRatingStore.getState();
      const cached = !forceRefresh ? store.albumsCache[target.ownerId] : undefined;
      if (cached) {
        store.setAlbumsState(target.ownerId, cached);
        return;
      }

      store.setAlbumsLoading(true);
      try {
        const raw = await runtime.endpoints.getAlbums(target.ownerId, {
          needSystem: true,
          ignoreAccessDenied: true,
        });
        const sorted = sortAndFilterAlbums(raw, target.ownerId);
        useRatingStore.getState().setAlbumsState(target.ownerId, sorted);
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        useRatingStore.getState().setAlbumsState(target.ownerId, [], msg);
      }
    },
    [runtime],
  );

  const handleSelectTarget = useCallback(
    (target: RatingTarget) => {
      const store = useRatingStore.getState();
      store.setActiveTarget(target);
      void loadAlbumsForTarget(target);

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
    [loadAlbumsForTarget],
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
      const target = override?.resumeFromCheckpoint?.target ?? override?.target ?? store.activeTarget;
      if (!target) return;

      const albumId = override?.resumeFromCheckpoint?.albumId ?? override?.albumId ?? store.selectedAlbumId;
      const metric = override?.resumeFromCheckpoint?.metric ?? override?.metric ?? store.rankingMetric;
      const effectiveTopN = override?.resumeFromCheckpoint?.topN ?? override?.topN ?? store.topN;
      const effectiveService =
        override?.resumeFromCheckpoint?.serviceAlbums ?? override?.serviceAlbums ?? store.serviceAlbums;
      const effectivePreFilter =
        override?.resumeFromCheckpoint?.preScanFilter ?? override?.preScanFilter ?? store.preScanFilter;

      const albumTitle =
        override?.resumeFromCheckpoint?.albumTitle ??
        (albumId === 'all'
          ? t('albumAll')
          : store.albums.find((a) => a.id === albumId)?.title ?? `#${albumId}`);

      store.setBannerError(null);

      // Record target into Recent Targets
      const updatedRecent = await runtime.recentTargetsStore.record(store.recentTargets, target);
      useRatingStore.getState().setRecentTargets(updatedRecent);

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
  useEffect(() => {
    if (initState.status !== 'ready' || !activeTarget) return;
    const hash = buildDeepLinkHash({
      uidGid: activeTarget.screenName,
      albumId: selectedAlbumId,
      sort: rankingMetric,
      dateFrom: preScanFilter.dateFrom,
      dateTo: preScanFilter.dateTo,
    });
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

  // Persist user preferences when scan settings change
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

  // Trigger deep-link auto-run once when initial ready state has deep-link target loaded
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
    return rankAndTrimPhotos(filtered, displayMetric, 'all', reverseOrder);
  }, [resultSnapshot, postScanFilter, displayMetric, reverseOrder]);

  const paginated = useMemo(
    () => paginatePhotos(filteredAndSortedPhotos, currentPage, APP_CONFIG.PHOTOS_PER_PAGE),
    [filteredAndSortedPhotos, currentPage],
  );

  const albumFacets = useMemo(() => {
    if (!resultSnapshot) return [];
    return getAvailableAlbumsFromPhotos(resultSnapshot.photos, resultSnapshot.albumTitleMap);
  }, [resultSnapshot]);

  const handleMinThresholdChange = useCallback(
    (val: number | null) => {
      const store = useRatingStore.getState();
      if (store.displayMetric === 'comments') {
        store.setPostScanFilter({ minComments: val });
      } else if (store.displayMetric === 'reposts') {
        store.setPostScanFilter({ minReposts: val });
      } else {
        store.setPostScanFilter({ minLikes: val });
      }
    },
    [],
  );

  const handleOpenLightbox = useCallback(
    (photo: VkPhoto) => {
      // Phase 5 replaces this direct fallback with full responsive PhotoLightbox
      bridge.openLink(getOriginalPhotoUrl(photo));
    },
    [bridge],
  );

  const handleTogglePhotoSelect = useCallback(
    (photo: VkPhoto, pageIndex: number, shiftKey: boolean) => {
      useRatingStore
        .getState()
        .togglePhotoSelection(photo, paginated.items, pageIndex, shiftKey);
    },
    [paginated.items],
  );

  const handleShowPartialFromCheckpoint = useCallback(
    async (checkpoint: RatingScanCheckpoint) => {
      if (!runtime) return;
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
        onChangeFilter={(patch) => useRatingStore.getState().setPostScanFilter(patch)}
        onResetFilters={() => useRatingStore.getState().resetPostScanFilter()}
      />
    </ModalRoot>
  );

  return (
    <SplitLayout modal={modal}>
      <SplitCol autoSpaced>
        <View activePanel="main">
          <Panel id="main">
            <PanelHeader
              after={
                <div className="pr-header-actions">
                  <PanelHeaderButton
                    aria-label={t('languageToggleTitle')}
                    title={t('languageToggleTitle')}
                    onClick={toggleLanguage}
                  >
                    <Subhead weight="2">{t('languageToggle')}</Subhead>
                  </PanelHeaderButton>
                </div>
              }
            >
              {t('appTitle')}
            </PanelHeader>

            <div className="pr-main-col">
              {initState.status === 'loading' && (
                <Group>
                  <Placeholder icon={<Spinner size="l" />} title={t('loadingInit')} />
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
                  {!isBusy && savedCheckpoints.length > 0 && (
                    <ResumeCheckpointBanner
                      checkpoints={savedCheckpoints}
                      disabled={isBusy}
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
                            {t('filterApplyBtn')}
                          </Button>
                        }
                      />
                    </Group>
                  )}

                  <TargetBar
                    target={activeTarget}
                    disabled={isBusy}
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

                  <TaskProgressCard
                    snapshot={taskSnapshot}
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
                      reverseOrder={reverseOrder}
                      postScanFilter={postScanFilter}
                      busy={isBusy}
                      onChangeMinThreshold={handleMinThresholdChange}
                      onToggleReverse={() =>
                        useRatingStore.getState().setReverseOrder(!reverseOrder)
                      }
                      onOpenFilters={() => setActiveModal('filters')}
                      onRescanGlobal={() => void executeScan({ metric: displayMetric })}
                      onSelectTop10={() =>
                        useRatingStore
                          .getState()
                          .selectTopNPhotos(filteredAndSortedPhotos, APP_CONFIG.WALL_POST_MAX_PHOTOS)
                      }
                      onToggleSelectPage={() =>
                        useRatingStore.getState().toggleSelectPage(paginated.items)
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
                    onResetFilters={() => useRatingStore.getState().resetPostScanFilter()}
                  />

                  <PaginationBar
                    page={paginated.page}
                    totalPages={paginated.totalPages}
                    onChangePage={(p) => useRatingStore.getState().setCurrentPage(p)}
                  />
                </>
              )}

              <footer className="pr-footer" aria-label="Footer">
                <a href={APP_CONFIG.AUTHOR_URL} target="_blank" rel="noopener noreferrer">
                  {t('footerAuthor')}
                </a>
                <span>·</span>
                <a href={APP_CONFIG.SUPPORT_GROUP_URL} target="_blank" rel="noopener noreferrer">
                  {t('footerSupport')}
                </a>
                <span>·</span>
                <span className="pr-version-tag">v{APP_CONFIG.APP_VERSION}</span>
                {bridge.isMock && (
                  <>
                    <span>·</span>
                    <span>{t('mockModeBadge')}</span>
                  </>
                )}
              </footer>
            </div>
          </Panel>
        </View>
      </SplitCol>
    </SplitLayout>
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

  const [appearance, setAppearance] = useState<AppearanceType>('light');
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
        // User declined scope prompt; remain cleanly in current degraded mode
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

        // Request full scopes with graceful fallback to minimal 'photos' scope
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

        // Resolve deep-link target if present, otherwise default to current user
        let initialTarget: RatingTarget | null = selfTarget;
        if (launchParams.deepLink.uidGid) {
          const resolved = await rt.endpoints
            .resolveTarget(launchParams.deepLink.uidGid)
            .catch(() => null);
          if (resolved) {
            initialTarget = resolved;
          }
        }
        if (cancelled) return;

        if (initialTarget) {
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
    <ConfigProvider colorScheme={appearance}>
      <AdaptivityProvider>
        <AppRoot>
          <I18nProvider initialLanguage={initialLanguage}>
            <PhotoRatingWorkspace
              bridge={bridge}
              launchParams={launchParams}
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
