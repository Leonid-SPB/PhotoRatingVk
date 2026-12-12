import { beforeEach, describe, expect, it } from 'vitest';
import { createMockVkBridge } from '../platform/mockBridge';
import {
  DEFAULT_PREFERENCES,
  PreferencesStore,
  RecentTargetsStore,
} from './preferencesStore';

describe('PreferencesStore & RecentTargetsStore', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('loads defaults, saves/patches preferences to VK Storage, and recovers from corrupted JSON', async () => {
    const bridge = createMockVkBridge(100001);
    const store = new PreferencesStore(bridge);

    const initial = await store.load();
    expect(initial).toEqual(DEFAULT_PREFERENCES);

    const patched = await store.patch(initial, {
      rankingMetric: 'engagement',
      topN: 1000,
      serviceAlbums: { wall: true, profile: false, saved: true },
    });
    expect(patched.rankingMetric).toBe('engagement');
    expect(patched.topN).toBe(1000);
    expect(patched.serviceAlbums.profile).toBe(false);

    const reloaded = await store.load();
    expect(reloaded.rankingMetric).toBe('engagement');
    expect(reloaded.topN).toBe(1000);

    // Corrupted VK Storage falls back cleanly to valid localStorage copy
    await bridge.storageSet('pr3_prefs_v1', '{broken-json');
    const recovered = await store.load();
    expect(recovered.rankingMetric).toBe('engagement');
  });

  it('records, deduplicates, caps at 15, removes, and clears recent targets', async () => {
    const bridge = createMockVkBridge(100001);
    const recent = new RecentTargetsStore(bridge);

    let list = await recent.load();
    expect(list).toEqual([]);

    for (let i = 1; i <= 18; i += 1) {
      list = await recent.record(
        list,
        {
          ownerId: i,
          entityType: 'user',
          screenName: `user_${i}`,
          title: `User ${i}`,
          avatarUrl: 'data:image/svg+xml;base64,abc',
        },
        1000 + i,
      );
    }

    expect(list).toHaveLength(15);
    expect(list[0]?.ownerId).toBe(18);
    expect(list[0]?.avatarUrl).toBeUndefined(); // strips data URLs to keep VK storage compact

    // Re-recording moves existing target to top without duplicating
    list = await recent.record(
      list,
      { ownerId: 10, entityType: 'user', screenName: 'user_10', title: 'User 10' },
      5000,
    );
    expect(list).toHaveLength(15);
    expect(list[0]?.ownerId).toBe(10);

    list = await recent.remove(list, 10);
    expect(list.some((item) => item.ownerId === 10)).toBe(false);

    list = await recent.clear();
    expect(list).toEqual([]);
  });
});
