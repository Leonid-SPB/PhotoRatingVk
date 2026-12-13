import { APP_CONFIG } from '../config/constants';

export type ScanAlbumRef = 'wall' | 'profile' | 'saved' | number;

export interface ScanBatchScriptParams {
  ownerId: number;
  startOffset: number;
  chunks?: number;
  chunkSize?: number;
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

function serializeAlbumId(albumId: ScanAlbumRef): string {
  if (typeof albumId === 'string') {
    if (!VALID_SERVICE_ALBUMS.has(albumId)) {
      throw new Error(`Invalid service album identifier: ${albumId}`);
    }
    return `"${albumId}"`;
  }
  return String(assertSafeInteger(albumId, 'albumId'));
}

/**
 * Ultra-lightweight O(chunks) VKScript core (~10 ops per chunk, ~40 ops total).
 * Avoids any per-photo loop inside VKScript so VK's ~1,000-operation `execute`
 * budget is never exceeded ("Too many operations", error 13).
 * Date filtering, metric scoring, and Top-N pruning run client-side in JS.
 */
function buildBatchScriptCore(apiCallExpr: string, params: ScanBatchScriptParams): string {
  const startOffset = assertPositiveRange(params.startOffset, 0, 10_000_000, 'startOffset');
  const chunks = assertPositiveRange(
    params.chunks ?? APP_CONFIG.EXECUTE_SCAN_MAX_CHUNKS,
    1,
    10,
    'chunks',
  );

  return (
    `var off=${startOffset};` +
    `var maxC=${chunks};` +
    'var pages=[];var tot=0;var scn=0;var c=0;var dn=0;' +
    'while(c<maxC){' +
    `var r=${apiCallExpr};` +
    'if(!r){if(scn==0){return {total:tot,scanned:scn,pages:pages,nextOffset:off,done:1,access_denied:1,partial_error:0};}return {total:tot,scanned:scn,pages:pages,nextOffset:off,done:0,access_denied:0,partial_error:1};}' +
    'tot=r.count;' +
    'var its=r.items;' +
    'var len=its.length;' +
    'if(len==0){dn=1;c=maxC;}else{' +
    'pages.push(its);' +
    'scn=scn+len;off=off+len;' +
    'if(off>=tot){dn=1;c=maxC;}else{c=c+1;}' +
    '}' +
    '}' +
    'return {total:tot,scanned:scn,pages:pages,nextOffset:off,done:dn,access_denied:0,partial_error:0};'
  );
}

/**
 * Multi-chunk VKScript `execute` fetching regular albums (`photos.getAll` with
 * `no_service_albums: 1`) without per-photo iteration inside VKScript.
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
 * Multi-chunk VKScript `execute` fetching a single regular or service album (`photos.get`)
 * without per-photo iteration inside VKScript.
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
