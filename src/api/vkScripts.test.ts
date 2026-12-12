import { describe, expect, it } from 'vitest';
import { buildScanAlbumPhotosScript, buildScanAllPhotosScript } from './vkScripts';

describe('vkScripts multi-chunk builders', () => {
  it('builds multi-chunk scanAllPhotos script with engagement formula and date range', () => {
    const code = buildScanAllPhotosScript({
      ownerId: -30666517,
      startOffset: 400,
      chunks: 5,
      chunkSize: 200,
      metric: 'engagement',
      minScore: 25,
      dateFromTs: 1735689600,
      dateToTs: 1767225599,
    });

    expect(code).toContain('var off=400;var maxC=5;var minS=25;var dFrom=1735689600;var dTo=1767225599;');
    expect(code).toContain('API.photos.getAll({owner_id:-30666517,offset:off,count:200,extended:1,photo_sizes:1,no_service_albums:1})');
    expect(code).toContain('it.comments.count*2');
    expect(code).toContain('it.reposts.count*3');
  });

  it('builds scanAlbumPhotos script for both service and numeric album IDs', () => {
    const serviceCode = buildScanAlbumPhotosScript({
      ownerId: 100001,
      albumId: 'wall',
      startOffset: 0,
      chunks: 3,
      metric: 'comments',
      minScore: 1,
    });
    expect(serviceCode).toContain('API.photos.get({owner_id:100001,album_id:"wall",offset:off,count:200');
    expect(serviceCode).toContain('it.comments.count');

    const numericCode = buildScanAlbumPhotosScript({
      ownerId: 100001,
      albumId: 101,
      startOffset: 0,
      chunks: 2,
      metric: 'date',
      minScore: 0,
    });
    expect(numericCode).toContain('album_id:101');
    expect(numericCode).toContain('var sc=it.date;');
  });

  it('rejects out-of-range chunk counts and invalid album identifiers', () => {
    expect(() =>
      buildScanAllPhotosScript({
        ownerId: 1,
        startOffset: 0,
        chunks: 99,
        metric: 'likes',
        minScore: 1,
      }),
    ).toThrow();

    expect(() =>
      buildScanAlbumPhotosScript({
        ownerId: 1,
        // @ts-expect-error testing runtime guard
        albumId: 'hacked";alert(1);//',
        startOffset: 0,
        metric: 'likes',
        minScore: 1,
      }),
    ).toThrow();
  });
});
