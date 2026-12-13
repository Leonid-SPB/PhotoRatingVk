import { describe, expect, it } from 'vitest';
import {
  buildDeepLinkHash,
  buildDeepLinkUrl,
  parseDeepLinkHash,
  parseLaunchParams,
} from './launchParams';

describe('launchParams & deep-link hash parsing', () => {
  it('parses valid VK launch params and deep-link hash', () => {
    const parsed = parseLaunchParams(
      '?vk_user_id=105876&vk_app_id=54931713&vk_platform=desktop_web&vk_language=en&vk_is_favorite=1',
      '#uidGid=tproger&albumId=-7&sort=engagement&from=2025-01-01&to=2025-12-31',
    );

    expect(parsed.vkUserId).toBe(105876);
    expect(parsed.vkAppId).toBe(54931713);
    expect(parsed.vkPlatform).toBe('desktop_web');
    expect(parsed.vkLanguage).toBe('en');
    expect(parsed.isFavorite).toBe(true);
    expect(parsed.isEmbeddedInVk).toBe(true);
    expect(parsed.deepLink).toEqual({
      uidGid: 'tproger',
      albumId: -7,
      sort: 'engagement',
      dateFrom: '2025-01-01',
      dateTo: '2025-12-31',
    });
  });

  it('sanitizes untrusted characters and rejects invalid dates/sorts', () => {
    const deep = parseDeepLinkHash(
      '#uidGid=<script>durov</script>&albumId=0&sort=invalid&from=2025-02-30&to=not-a-date',
    );
    expect(deep.uidGid).toBe('scriptdurovscript');
    expect(deep.albumId).toBe('all');
    expect(deep.sort).toBeNull();
    expect(deep.dateFrom).toBeNull();
    expect(deep.dateTo).toBeNull();
  });

  it('builds canonical deep-link hashes and URLs', () => {
    expect(
      buildDeepLinkHash({
        uidGid: 'durov',
        albumId: 'all',
        sort: 'engagement',
      }),
    ).toBe('uidGid=durov&albumId=0');

    expect(
      buildDeepLinkHash({
        uidGid: 'durov',
        albumId: 'all',
        sort: 'likes',
      }),
    ).toBe('uidGid=durov&albumId=0&sort=likes');

    expect(
      buildDeepLinkUrl({
        uidGid: 'tproger',
        albumId: 401,
        sort: 'comments',
        dateFrom: '2026-01-01',
        dateTo: '2026-12-31',
      }),
    ).toBe(
      'https://vk.ru/app54931713#uidGid=tproger&albumId=401&sort=comments&from=2026-01-01&to=2026-12-31',
    );
  });
});
