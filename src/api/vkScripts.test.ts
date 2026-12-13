import { describe, expect, it } from 'vitest';
import { buildScanAlbumPhotosScript, buildScanAllPhotosScript } from './vkScripts';

describe('vkScripts O(chunks) batch builders', () => {
  it('builds lightweight scanAllPhotos script without any per-photo inner loop', () => {
    const code = buildScanAllPhotosScript({
      ownerId: -30666517,
      startOffset: 400,
      chunks: 3,
      chunkSize: 200,
    });

    expect(code).toContain('var off=400;var maxC=3;');
    expect(code).toContain(
      'API.photos.getAll({owner_id:-30666517,offset:off,count:200,extended:1,photo_sizes:1,no_service_albums:1})',
    );
    expect(code).toContain('pages.push(its);');
    // Crucial regression guard: never iterate over individual photos inside VKScript
    expect(code).not.toContain('while(i<len)');
  });

  it('builds scanAlbumPhotos script for both service and numeric album IDs', () => {
    const serviceCode = buildScanAlbumPhotosScript({
      ownerId: 100001,
      albumId: 'wall',
      startOffset: 0,
      chunks: 3,
    });
    expect(serviceCode).toContain(
      'API.photos.get({owner_id:100001,album_id:"wall",offset:off,count:200',
    );
    expect(serviceCode).not.toContain('while(i<len)');

    const numericCode = buildScanAlbumPhotosScript({
      ownerId: 100001,
      albumId: 101,
      startOffset: 0,
      chunks: 2,
    });
    expect(numericCode).toContain('album_id:101');
  });

  it('rejects out-of-range chunk counts and invalid album identifiers', () => {
    expect(() =>
      buildScanAllPhotosScript({
        ownerId: 1,
        startOffset: 0,
        chunks: 99,
      }),
    ).toThrow();

    expect(() =>
      buildScanAlbumPhotosScript({
        ownerId: 1,
        // @ts-expect-error testing runtime guard
        albumId: 'hacked";alert(1);//',
        startOffset: 0,
      }),
    ).toThrow();
  });
});
