import {
  buildExportHtmlGallery,
  buildRatingZipBytes,
  sanitizeFilename,
  triggerBlobDownload,
  type RatingExportContext,
  type ZipPhotoEntry,
} from '../../domain/exportService';
import { getPhotoFullUrl } from '../../domain/photos';
import { getPhotoScore } from '../../domain/ranking';
import type { VkPhoto } from '../../domain/types';
import type { TaskEngine, TaskSnapshot } from '../taskEngine';

export type ExportModeUsed = 'zip' | 'html_fallback' | 'unsupported';

export interface ExportTaskOptions {
  context: RatingExportContext;
  photos: VkPhoto[];
  supportsZipDownload: boolean;
  taskEngine: TaskEngine;
  label: string;
  fetchFn?: typeof fetch;
  downloadFn?: (blob: Blob, filename: string) => boolean;
}

export interface ExportTaskOutcome {
  snapshot: TaskSnapshot;
  modeUsed: ExportModeUsed;
  downloadedCount: number;
  failedCount: number;
  filename: string;
}

function guessExtension(contentType: string | null, url: string): string {
  if (contentType?.includes('png')) return 'png';
  if (contentType?.includes('webp')) return 'webp';
  if (contentType?.includes('svg')) return 'svg';
  if (url.toLowerCase().endsWith('.png')) return 'png';
  return 'jpg';
}

export async function runExportTask(options: ExportTaskOptions): Promise<ExportTaskOutcome> {
  const total = options.photos.length;
  const dateStamp = new Date().toISOString().slice(0, 10);
  const baseName = sanitizeFilename(`${options.context.target.screenName}_rating_${dateStamp}`);
  const fetchImpl = options.fetchFn ?? globalThis.fetch;
  const downloadImpl = options.downloadFn ?? triggerBlobDownload;

  let modeUsed: ExportModeUsed = options.supportsZipDownload ? 'zip' : 'html_fallback';
  let downloadedCount = 0;
  let failedCount = 0;
  let filename = `${baseName}.zip`;

  const { snapshot } = await options.taskEngine.runTask<void>({
    type: 'export',
    label: options.label,
    total: Math.max(1, total),
    run: async (ctx) => {
      if (total === 0) {
        return { data: undefined };
      }

      if (!options.supportsZipDownload) {
        modeUsed = 'html_fallback';
        filename = `${baseName}.html`;
        const html = buildExportHtmlGallery(options.context, options.photos);
        const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
        if (!downloadImpl(blob, filename)) {
          modeUsed = 'unsupported';
        }
        ctx.reportProgress({ processed: total, total });
        return { data: undefined };
      }

      const CONCURRENCY = 4;
      const orderedEntries: Array<ZipPhotoEntry | null> = new Array(total).fill(null);
      let nextIdx = 0;

      const worker = async () => {
        while (true) {
          await ctx.waitIfPaused();
          if (ctx.signal.aborted) break;

          const i = nextIdx;
          if (i >= total) break;
          nextIdx += 1;

          const photo = options.photos[i];
          if (!photo) continue;

          const url = getPhotoFullUrl(photo);
          let bytes: Uint8Array | null = null;
          let ext = 'jpg';

          if (url && !url.startsWith('./')) {
            for (let attempt = 0; attempt < 2; attempt += 1) {
              if (ctx.signal.aborted) break;
              try {
                const resp = await fetchImpl(url, {
                  mode: 'cors',
                  credentials: 'omit',
                  signal: ctx.signal,
                });
                if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
                ext = guessExtension(resp.headers.get('content-type'), url);
                const buf = await resp.arrayBuffer();
                bytes = new Uint8Array(buf);
                break;
              } catch (err) {
                if (ctx.signal.aborted) throw err;
              }
            }
          }

          if (bytes && bytes.byteLength > 0) {
            const padRank = String(i + 1).padStart(4, '0');
            const score = getPhotoScore(photo, options.context.metric);
            orderedEntries[i] = {
              photo,
              fileName: `${padRank}_${options.context.metric}${score}_${photo.id}.${ext}`,
              bytes,
            };
            downloadedCount += 1;
          } else {
            failedCount += 1;
          }

          ctx.reportProgress({
            processed: downloadedCount + failedCount,
            total,
          });
        }
      };

      const workerCount = Math.min(CONCURRENCY, total);
      await Promise.all(Array.from({ length: workerCount }, () => worker()));

      const entries = orderedEntries.filter((e): e is ZipPhotoEntry => e !== null);

      if (ctx.signal.aborted) {
        return { data: undefined };
      }

      if (entries.length === 0) {
        modeUsed = 'html_fallback';
        filename = `${baseName}.html`;
        const html = buildExportHtmlGallery(options.context, options.photos);
        const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
        if (!downloadImpl(blob, filename)) {
          modeUsed = 'unsupported';
        }
        return { data: undefined };
      }

      const zipBytes = buildRatingZipBytes(options.context, options.photos, entries);
      const copy = new Uint8Array(zipBytes.byteLength);
      copy.set(zipBytes);
      const zipBlob = new Blob([copy.buffer], { type: 'application/zip' });
      modeUsed = 'zip';
      filename = `${baseName}.zip`;
      if (!downloadImpl(zipBlob, filename)) {
        modeUsed = 'unsupported';
      }

      return { data: undefined };
    },
  });

  return {
    snapshot,
    modeUsed,
    downloadedCount,
    failedCount,
    filename,
  };
}
