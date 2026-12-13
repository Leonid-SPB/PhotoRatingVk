import { APP_CONFIG } from '../../config/constants';
import type { VkApiEndpoints } from '../../api/endpoints';
import { VkApiError } from '../../api/errors';
import type { ExecuteScanBatchResult } from '../../api/validators';
import { buildAlbumTitleMap } from '../../domain/albums';
import { photoCanonicalKey } from '../../domain/photos';
import {
  dateStringToEndTs,
  dateStringToStartTs,
  getPhotoScore,
  mergeScannedBatch,
} from '../../domain/ranking';
import type {
  PreScanFilter,
  RankingMetric,
  RatingResultSnapshot,
  RatingScanCheckpoint,
  RatingTarget,
  ScanPhaseState,
  ScanSourceKind,
  ServiceAlbumToggles,
  TopNLimit,
  VkAlbum,
  VkPhoto,
} from '../../domain/types';
import type { AppLanguage } from '../../i18n/detect';
import type { TaskEngine } from '../taskEngine';

interface BatchPlan {
  mode: 'execute' | 'direct';
  chunks: number;
  chunkSize: number;
}

const BATCH_STEP_DOWN_LADDER: readonly BatchPlan[] = [
  { mode: 'execute', chunks: 3, chunkSize: 200 },
  { mode: 'execute', chunks: 2, chunkSize: 200 },
  { mode: 'execute', chunks: 1, chunkSize: 200 },
  { mode: 'direct', chunks: 1, chunkSize: 200 },
  { mode: 'direct', chunks: 1, chunkSize: 100 },
];

export interface RunRatingScanOptions {
  endpoints: VkApiEndpoints;
  taskEngine: TaskEngine;
  target: RatingTarget;
  albumId: 'all' | number;
  albumTitle: string;
  knownAlbums: VkAlbum[];
  serviceAlbums: ServiceAlbumToggles;
  metric: RankingMetric;
  topN: TopNLimit;
  preScanFilter: PreScanFilter;
  lang?: AppLanguage;
  initialChunksPerExecute?: number;
  resumeFromCheckpoint?: RatingScanCheckpoint;
  phaseLabelFn?: (source: ScanSourceKind) => string;
  countingLabel?: string;
  albumTitlesLabel?: string;
}

function defaultPhaseLabel(source: ScanSourceKind): string {
  switch (source) {
    case 'regular':
      return 'Regular albums';
    case 'wall':
      return 'Wall photos';
    case 'profile':
      return 'Profile photos';
    case 'saved':
      return 'Saved photos';
    case 'single_album':
      return 'Album photos';
  }
}

export async function buildPartialResultFromCheckpoint(
  checkpoint: RatingScanCheckpoint,
  endpoints: VkApiEndpoints,
  knownAlbums: VkAlbum[],
  lang: AppLanguage = 'ru',
): Promise<RatingResultSnapshot> {
  const albumTitleMap = await buildAlbumTitleMap(
    knownAlbums,
    checkpoint.collectedPhotos,
    (ids) =>
      endpoints.getAlbums(checkpoint.target.ownerId, {
        albumIds: ids,
        needSystem: true,
        ignoreAccessDenied: true,
      }),
    lang,
  );

  return {
    target: checkpoint.target,
    albumId: checkpoint.albumId,
    albumTitle: checkpoint.albumTitle,
    serviceAlbums: checkpoint.serviceAlbums,
    metric: checkpoint.metric,
    topN: checkpoint.topN,
    preScanFilter: checkpoint.preScanFilter,
    wasServerPruned: checkpoint.wasServerPruned,
    isPartial: true,
    totalPhotosInScope: checkpoint.totalPhotos,
    scannedPhotosCount: checkpoint.scannedPhotos,
    ratedPhotosCount: checkpoint.ratedPhotos,
    photos: checkpoint.collectedPhotos,
    albumTitleMap,
    completedAt: Date.now(),
  };
}

export async function runRatingScan(
  options: RunRatingScanOptions,
): Promise<{
  status: ReturnType<TaskEngine['getSnapshot']>['status'];
  result?: RatingResultSnapshot;
  errorMessage: string | null;
}> {
  const {
    endpoints,
    taskEngine,
    target,
    albumId,
    albumTitle,
    knownAlbums,
    serviceAlbums,
    metric,
    topN,
    preScanFilter,
    lang = 'ru',
    resumeFromCheckpoint,
    phaseLabelFn = defaultPhaseLabel,
    countingLabel = lang === 'ru' ? 'Подсчёт фотографий' : 'Counting photos',
    albumTitlesLabel = lang === 'ru' ? 'Загрузка названий альбомов' : 'Loading album titles',
  } = options;

  const ownerId = target.ownerId;
  const isCommunity = ownerId < 0;
  const dateFromTs = dateStringToStartTs(preScanFilter.dateFrom);
  const dateToTs = dateStringToEndTs(preScanFilter.dateTo);

  const createdAt = resumeFromCheckpoint?.createdAt ?? Date.now();
  const baseMinScore = metric === 'date' ? 0 : 1;

  const { snapshot, data } = await taskEngine.runTask<RatingResultSnapshot>({
    id: resumeFromCheckpoint?.id,
    type: 'rating_scan',
    label: resumeFromCheckpoint
      ? phaseLabelFn(albumId === 'all' ? 'regular' : 'single_album')
      : countingLabel,
    total: resumeFromCheckpoint?.totalPhotos ?? 0,
    run: async (ctx) => {
      let phases: ScanPhaseState[];
      let totalPhotos: number;
      let scannedPhotos: number;
      let ratedPhotos: number;
      let currentMinScore: number;
      let wasServerPruned: boolean;
      let collectedPhotos: VkPhoto[];
      let seenKeys: Set<string>;
      const ratedSeenKeys = new Set<string>();

      if (resumeFromCheckpoint) {
        phases = resumeFromCheckpoint.phases.map((p) => ({ ...p }));
        totalPhotos = resumeFromCheckpoint.totalPhotos;
        scannedPhotos = resumeFromCheckpoint.scannedPhotos;
        ratedPhotos = resumeFromCheckpoint.ratedPhotos;
        currentMinScore = resumeFromCheckpoint.currentMinScore;
        wasServerPruned = resumeFromCheckpoint.wasServerPruned;
        collectedPhotos = [...resumeFromCheckpoint.collectedPhotos];
        seenKeys = new Set(resumeFromCheckpoint.seenPhotoKeys);
        for (const k of seenKeys) {
          ratedSeenKeys.add(k);
        }
      } else {
        phases = [];
        scannedPhotos = 0;
        ratedPhotos = 0;
        currentMinScore = baseMinScore;
        wasServerPruned = false;
        collectedPhotos = [];
        seenKeys = new Set<string>();

        if (albumId !== 'all') {
          ctx.reportProgress({
            processed: 0,
            total: 0,
            ratedCount: 0,
            label: countingLabel,
          });
          const cnt = await endpoints.getAlbumPhotoCount(ownerId, albumId, {
            signal: ctx.signal,
            ignoreAccessDenied: true,
          });
          phases.push({
            source: 'single_album',
            albumId,
            totalCount: cnt,
            offset: 0,
            done: cnt === 0,
          });
        } else {
          ctx.reportProgress({
            processed: 0,
            total: 0,
            ratedCount: 0,
            label: `${countingLabel}: ${phaseLabelFn('regular')}`,
          });
          const regularCount = await endpoints.getAllRegularPhotosCount(ownerId, {
            signal: ctx.signal,
            ignoreAccessDenied: true,
          });
          phases.push({
            source: 'regular',
            totalCount: regularCount,
            offset: 0,
            done: regularCount === 0,
          });

          if (serviceAlbums.wall) {
            ctx.reportProgress({
              processed: 0,
              total: phases.reduce((sum, p) => sum + p.totalCount, 0),
              ratedCount: 0,
              label: `${countingLabel}: ${phaseLabelFn('wall')}`,
            });
            const wallCount = await endpoints.getAlbumPhotoCount(ownerId, 'wall', {
              signal: ctx.signal,
              ignoreAccessDenied: true,
            });
            phases.push({
              source: 'wall',
              totalCount: wallCount,
              offset: 0,
              done: wallCount === 0,
            });
          }

          if (serviceAlbums.profile) {
            ctx.reportProgress({
              processed: 0,
              total: phases.reduce((sum, p) => sum + p.totalCount, 0),
              ratedCount: 0,
              label: `${countingLabel}: ${phaseLabelFn('profile')}`,
            });
            const profileCount = await endpoints.getAlbumPhotoCount(ownerId, 'profile', {
              signal: ctx.signal,
              ignoreAccessDenied: true,
            });
            phases.push({
              source: 'profile',
              totalCount: profileCount,
              offset: 0,
              done: profileCount === 0,
            });
          }

          if (serviceAlbums.saved && !isCommunity) {
            ctx.reportProgress({
              processed: 0,
              total: phases.reduce((sum, p) => sum + p.totalCount, 0),
              ratedCount: 0,
              label: `${countingLabel}: ${phaseLabelFn('saved')}`,
            });
            const savedCount = await endpoints.getAlbumPhotoCount(ownerId, 'saved', {
              signal: ctx.signal,
              ignoreAccessDenied: true,
            });
            phases.push({
              source: 'saved',
              totalCount: savedCount,
              offset: 0,
              done: savedCount === 0,
            });
          }
        }

        totalPhotos = phases.reduce((sum, p) => sum + p.totalCount, 0);
      }

      ctx.reportProgress({
        processed: scannedPhotos,
        total: totalPhotos,
        ratedCount: ratedPhotos,
      });

      const requestedChunks = options.initialChunksPerExecute ?? APP_CONFIG.EXECUTE_SCAN_MAX_CHUNKS;
      let planIndex = BATCH_STEP_DOWN_LADDER.findIndex(
        (plan) => plan.mode === 'execute' && plan.chunks <= requestedChunks,
      );
      if (planIndex < 0) planIndex = 0;

      for (const phase of phases) {
        if (phase.done) continue;
        const label = phaseLabelFn(phase.source);
        ctx.reportProgress({
          processed: scannedPhotos,
          total: totalPhotos,
          ratedCount: ratedPhotos,
          label,
        });

        while (!phase.done) {
          await ctx.waitIfPaused();
          if (ctx.isPartialStopRequested()) {
            break;
          }

          const plan =
            BATCH_STEP_DOWN_LADDER[planIndex] ??
            BATCH_STEP_DOWN_LADDER[BATCH_STEP_DOWN_LADDER.length - 1]!;

          let batch: ExecuteScanBatchResult;
          try {
            if (phase.source === 'regular') {
              batch =
                plan.mode === 'execute'
                  ? await endpoints.scanAllPhotosBatch(
                      {
                        ownerId,
                        startOffset: phase.offset,
                        chunks: plan.chunks,
                        chunkSize: plan.chunkSize,
                      },
                      { signal: ctx.signal },
                    )
                  : await endpoints.getAllPhotosDirectBatch(
                      ownerId,
                      phase.offset,
                      plan.chunkSize,
                      { signal: ctx.signal },
                    );
            } else {
              const targetAlbumRef =
                phase.source === 'single_album' ? (phase.albumId ?? 0) : phase.source;
              batch =
                plan.mode === 'execute'
                  ? await endpoints.scanAlbumPhotosBatch(
                      {
                        ownerId,
                        albumId: targetAlbumRef,
                        startOffset: phase.offset,
                        chunks: plan.chunks,
                        chunkSize: plan.chunkSize,
                      },
                      { signal: ctx.signal },
                    )
                  : await endpoints.getAlbumPhotosDirectBatch(
                      ownerId,
                      targetAlbumRef,
                      phase.offset,
                      plan.chunkSize,
                      { signal: ctx.signal },
                    );
            }
          } catch (err) {
            if (err instanceof VkApiError && err.kind === 'captcha') {
              taskEngine.pause('captcha');
              await ctx.waitIfPaused();
              if (ctx.isPartialStopRequested()) {
                break;
              }
              continue;
            }
            if (
              err instanceof VkApiError &&
              (err.kind === 'execute_overflow' || err.kind === 'transient') &&
              planIndex + 1 < BATCH_STEP_DOWN_LADDER.length
            ) {
              planIndex += 1;
              continue;
            }
            if (err instanceof VkApiError && err.kind === 'access_denied') {
              phase.done = true;
              break;
            }
            throw err;
          }

          if (batch.accessDenied) {
            phase.done = true;
            break;
          }

          // Apply pre-scan date bounds and compute unique rated count client-side in JS
          const periodItems: VkPhoto[] = [];
          let ratedInBatch = 0;
          for (const item of batch.items) {
            if (dateFromTs > 0 && item.date < dateFromTs) continue;
            if (dateToTs > 0 && item.date > dateToTs) continue;
            const key = photoCanonicalKey(item);
            const sc = getPhotoScore(item, metric);
            if (!ratedSeenKeys.has(key)) {
              ratedSeenKeys.add(key);
              if (sc > 0) ratedInBatch += 1;
            }
            if (sc >= currentMinScore) {
              periodItems.push(item);
            }
          }

          const merged = mergeScannedBatch({
            existing: collectedPhotos,
            seenKeys,
            incoming: periodItems,
            metric,
            topN,
            currentMinScore,
          });

          collectedPhotos = merged.photos;
          if (merged.pruned) {
            wasServerPruned = true;
          }
          currentMinScore = merged.nextMinScore;

          scannedPhotos += batch.scanned;
          ratedPhotos += ratedInBatch;
          phase.offset = batch.nextOffset;
          if (batch.total > phase.totalCount) {
            totalPhotos += batch.total - phase.totalCount;
            phase.totalCount = batch.total;
          }
          if (batch.partialError) {
            if (planIndex + 1 < BATCH_STEP_DOWN_LADDER.length) {
              planIndex += 1;
            }
            phase.done = false;
          } else {
            phase.done = batch.done || batch.scanned === 0;
          }

          ctx.reportProgress({
            processed: scannedPhotos,
            total: Math.max(totalPhotos, scannedPhotos),
            ratedCount: ratedPhotos,
            label,
          });

          await ctx.saveCheckpoint({
            id: ctx.taskId,
            type: 'rating_scan',
            status: ctx.isPaused() ? 'paused' : 'running',
            createdAt,
            updatedAt: Date.now(),
            target,
            albumId,
            albumTitle,
            serviceAlbums,
            metric,
            topN,
            preScanFilter,
            phases: phases.map((p) => ({ ...p })),
            totalPhotos: Math.max(totalPhotos, scannedPhotos),
            scannedPhotos,
            ratedPhotos,
            currentMinScore,
            wasServerPruned,
            collectedPhotos,
            seenPhotoKeys: Array.from(seenKeys),
          });
        }

        if (ctx.isPartialStopRequested()) {
          break;
        }
      }

      const isPartial = ctx.isPartialStopRequested() && phases.some((p) => !p.done);

      if (collectedPhotos.length > 0) {
        ctx.reportProgress({
          processed: scannedPhotos,
          total: Math.max(totalPhotos, scannedPhotos),
          ratedCount: ratedPhotos,
          label: albumTitlesLabel,
        });
      }

      const albumTitleMap = await buildAlbumTitleMap(
        knownAlbums,
        collectedPhotos,
        (ids) =>
          endpoints.getAlbums(ownerId, {
            albumIds: ids,
            needSystem: true,
            ignoreAccessDenied: true,
            signal: ctx.signal,
          }),
        lang,
      );

      const result: RatingResultSnapshot = {
        target,
        albumId,
        albumTitle,
        serviceAlbums,
        metric,
        topN,
        preScanFilter,
        wasServerPruned,
        isPartial,
        totalPhotosInScope: Math.max(totalPhotos, scannedPhotos),
        scannedPhotosCount: scannedPhotos,
        ratedPhotosCount: ratedPhotos,
        photos: collectedPhotos,
        albumTitleMap,
        completedAt: Date.now(),
      };

      return { data: result, partial: isPartial };
    },
  });

  return {
    status: snapshot.status,
    result: data,
    errorMessage: snapshot.errorMessage,
  };
}
