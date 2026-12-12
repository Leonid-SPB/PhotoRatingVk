import { APP_CONFIG } from '../config/constants';
import type { RankingMetric } from '../domain/types';

export type ScanAlbumRef = 'wall' | 'profile' | 'saved' | number;

export interface ScanBatchScriptParams {
  ownerId: number;
  startOffset: number;
  chunks?: number;
  chunkSize?: number;
  metric: RankingMetric;
  minScore: number;
  dateFromTs?: number;
  dateToTs?: number;
}

export interface ScanAlbumBatchScriptParams extends ScanBatchScriptParams {
  albumId: ScanAlbumRef;
}

const VALID_SERVICE_ALBUMS = new Set(['wall', 'profile', 'saved']);

function assertSafeInteger(value: number, name: string): number {
  if (!Number.isSafeInteger(value)) {
    throw new Error(`Invalid integer for VKScript param "${name}": ${String(value)}`);
  }
  return value;
}

function assertPositiveRange(value: number, min: number, max: number, name: string): number {
  const safe = assertSafeInteger(value, name);
  if (safe < min || safe > max) {
    throw new Error(`Out-of-range VKScript param "${name}": ${safe} (expected ${min}..${max})`);
  }
  return safe;
}

function buildMetricScoreSnippet(metric: RankingMetric): string {
  switch (metric) {
    case 'likes':
      return 'var sc=0;if(it.likes){sc=it.likes.count;}';
    case 'comments':
      return 'var sc=0;if(it.comments){sc=it.comments.count;}';
    case 'reposts':
      return 'var sc=0;if(it.reposts){sc=it.reposts.count;}';
    case 'engagement':
      return 'var sc=0;if(it.likes){sc=sc+it.likes.count;}if(it.comments){sc=sc+it.comments.count*2;}if(it.reposts){sc=sc+it.reposts.count*3;}';
    case 'date':
      return 'var sc=it.date;';
  }
}

function serializeAlbumId(albumId: ScanAlbumRef): string {
  if (typeof albumId === 'string') {
    if (!VALID_SERVICE_ALBUMS.has(albumId)) {
      throw new Error(`Invalid service album identifier: ${albumId}`);
    }
    return `"${albumId}"`;
  }
  return String(assertSafeInteger(albumId, 'albumId'));
}

function buildBatchScriptCore(apiCallExpr: string, params: ScanBatchScriptParams): string {
  const startOffset = assertPositiveRange(params.startOffset, 0, 10_000_000, 'startOffset');
  const chunks = assertPositiveRange(
    params.chunks ?? APP_CONFIG.EXECUTE_SCAN_MAX_CHUNKS,
    1,
    10,
    'chunks',
  );
  const minScore = assertPositiveRange(params.minScore, 0, 10_000_000_000, 'minScore');
  const dateFromTs = assertPositiveRange(params.dateFromTs ?? 0, 0, 10_000_000_000, 'dateFromTs');
  const dateToTs = assertPositiveRange(params.dateToTs ?? 0, 0, 10_000_000_000, 'dateToTs');
  const scoreSnippet = buildMetricScoreSnippet(params.metric);

  return (
    `var off=${startOffset};` +
    `var maxC=${chunks};` +
    `var minS=${minScore};` +
    `var dFrom=${dateFromTs};` +
    `var dTo=${dateToTs};` +
    'var rsp=[];var tot=0;var scn=0;var rtd=0;var c=0;var dn=0;' +
    'while(c<maxC){' +
    `var r=${apiCallExpr};` +
    'if(!r){return {total:tot,scanned:scn,rated:rtd,items:rsp,nextOffset:off,done:1,access_denied:1};}' +
    'tot=r.count;' +
    'var its=r.items;' +
    'var len=its.length;' +
    'if(len==0){dn=1;c=maxC;}else{' +
    'var i=0;' +
    'while(i<len){' +
    'var it=its[i];' +
    'var okD=1;' +
    'if(dFrom>0){if(it.date<dFrom){okD=0;}}' +
    'if(dTo>0){if(it.date>dTo){okD=0;}}' +
    'if(okD==1){' +
    scoreSnippet +
    'if(sc>0){rtd=rtd+1;}' +
    'if(sc>=minS){rsp.push(it);}' +
    '}' +
    'i=i+1;' +
    '}' +
    'scn=scn+len;off=off+len;' +
    'if(off>=tot){dn=1;c=maxC;}else{c=c+1;}' +
    '}' +
    '}' +
    'return {total:tot,scanned:scn,rated:rtd,items:rsp,nextOffset:off,done:dn,access_denied:0};'
  );
}

/**
 * Multi-chunk VKScript `execute` scanning regular albums (`photos.getAll` with
 * `no_service_albums: 1`), applying pre-scan date bounds and server-side metric pruning.
 */
export function buildScanAllPhotosScript(params: ScanBatchScriptParams): string {
  const ownerId = assertSafeInteger(params.ownerId, 'ownerId');
  const chunkSize = assertPositiveRange(
    params.chunkSize ?? APP_CONFIG.GET_PHOTOS_CHUNK_SIZE,
    1,
    200,
    'chunkSize',
  );
  const apiCall = `API.photos.getAll({owner_id:${ownerId},offset:off,count:${chunkSize},extended:1,photo_sizes:1,no_service_albums:1})`;
  return buildBatchScriptCore(apiCall, params);
}

/**
 * Multi-chunk VKScript `execute` scanning a single regular or service album (`photos.get`),
 * applying pre-scan date bounds and server-side metric pruning.
 */
export function buildScanAlbumPhotosScript(params: ScanAlbumBatchScriptParams): string {
  const ownerId = assertSafeInteger(params.ownerId, 'ownerId');
  const chunkSize = assertPositiveRange(
    params.chunkSize ?? APP_CONFIG.GET_PHOTOS_CHUNK_SIZE,
    1,
    1000,
    'chunkSize',
  );
  const albumExpr = serializeAlbumId(params.albumId);
  const apiCall = `API.photos.get({owner_id:${ownerId},album_id:${albumExpr},offset:off,count:${chunkSize},extended:1,photo_sizes:1})`;
  return buildBatchScriptCore(apiCall, params);
}
