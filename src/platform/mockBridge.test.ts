import { describe, expect, it } from 'vitest';
import { createMockVkBridge } from './mockBridge';

const BASE_PARAMS = { access_token: 'mock', v: '5.199' };

describe('MockVkBridgeAdapter', () => {
  it('resolves users, groups, events, and returns [] for unknown screen names', async () => {
    const bridge = createMockVkBridge(100001);

    expect(
      await bridge.callApiMethod('utils.resolveScreenName', {
        ...BASE_PARAMS,
        screen_name: 'durov',
      }),
    ).toEqual({ type: 'user', object_id: 1 });

    expect(
      await bridge.callApiMethod('utils.resolveScreenName', {
        ...BASE_PARAMS,
        screen_name: 'vk_fest_event',
      }),
    ).toEqual({ type: 'event', object_id: 90001234 });

    expect(
      await bridge.callApiMethod('utils.resolveScreenName', {
        ...BASE_PARAMS,
        screen_name: 'does_not_exist_xyz',
      }),
    ).toEqual([]);
  });

  it('returns VK API v5.199 { groups: [...] } shape for groups.getById', async () => {
    const bridge = createMockVkBridge(100001);
    const res = (await bridge.callApiMethod('groups.getById', {
      ...BASE_PARAMS,
      group_ids: '30666517',
    })) as { groups: Array<{ id: number; screen_name: string }> };

    expect(res.groups).toHaveLength(1);
    expect(res.groups[0]?.screen_name).toBe('tproger');
  });

  it('supports VK Storage, wall post box, story box, and multi-chunk execute scan', async () => {
    const bridge = createMockVkBridge(100001);

    await bridge.storageSet('pr3_prefs_v1', '{"version":1}');
    expect(await bridge.storageGet(['pr3_prefs_v1', 'missing_key'])).toEqual({
      pr3_prefs_v1: '{"version":1}',
      missing_key: '',
    });

    const post = await bridge.showWallPostBox({
      message: 'Top photos',
      attachments: 'photo100001_10001',
    });
    expect(post.postId).toBeGreaterThan(0);
    expect(bridge.mockState.wallPosts).toHaveLength(1);

    const storyOk = await bridge.showStoryBox({
      backgroundType: 'image',
      url: 'https://vk.ru/example.jpg',
      attachment: { text: 'open', type: 'url', url: 'https://vk.ru/app54931713#uidGid=id100001' },
    });
    expect(storyOk).toBe(true);
    expect(bridge.mockState.stories).toHaveLength(1);

    const execRes = (await bridge.callApiMethod('execute', {
      ...BASE_PARAMS,
      code: 'var off=0;var maxC=5;var minS=1;var dFrom=0;var dTo=0;API.photos.getAll({owner_id:100001,count:200});',
    })) as { total: number; scanned: number; items: unknown[]; done: number };
    expect(execRes.total).toBeGreaterThan(0);
    expect(execRes.scanned).toBe(execRes.total);
    expect(execRes.done).toBe(1);
    expect(execRes.items.length).toBeGreaterThan(0);
  });
});
