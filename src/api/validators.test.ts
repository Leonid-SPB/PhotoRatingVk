import { describe, expect, it } from 'vitest';
import {
  GroupsGetByIdResponseSchema,
  ResolveScreenNameResponseSchema,
  VkPhotoSchema,
  validateExecuteScanBatchResponse,
  validateWithSchema,
} from './validators';

describe('Zod VK API v5.199 validators', () => {
  it('normalizes both v5.199 { groups: [...] } and legacy [...] shapes for groups.getById', () => {
    const v5199 = validateWithSchema(GroupsGetByIdResponseSchema, {
      groups: [{ id: 30666517, name: 'Tproger', type: 'page', screen_name: 'tproger' }],
    });
    expect(v5199.ok).toBe(true);
    if (v5199.ok) {
      expect(v5199.data[0]?.type).toBe('page');
    }

    const legacy = validateWithSchema(GroupsGetByIdResponseSchema, [
      { id: 90001234, name: 'VK Fest', type: 'event' },
    ]);
    expect(legacy.ok).toBe(true);
    if (legacy.ok) {
      expect(legacy.data[0]?.type).toBe('event');
    }
  });

  it('parses utils.resolveScreenName hit and empty-array miss', () => {
    const hit = validateWithSchema(ResolveScreenNameResponseSchema, {
      type: 'event',
      object_id: 90001234,
    });
    expect(hit).toEqual({ ok: true, data: { type: 'event', object_id: 90001234 } });

    const miss = validateWithSchema(ResolveScreenNameResponseSchema, []);
    expect(miss).toEqual({ ok: true, data: null });
  });

  it('applies safe defaults for optional photo counters and sizes', () => {
    const res = validateWithSchema(VkPhotoSchema, {
      id: 42,
      album_id: -7,
      owner_id: 100,
    });
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.data.likes.count).toBe(0);
      expect(res.data.comments.count).toBe(0);
      expect(res.data.reposts.count).toBe(0);
      expect(res.data.sizes).toEqual([]);
    }
  });

  it('validates execute scan batch responses including numeric done/access_denied flags', () => {
    const ok = validateExecuteScanBatchResponse({
      total: 100,
      scanned: 100,
      rated: 85,
      items: [],
      nextOffset: 100,
      done: 1,
      access_denied: 0,
    });
    expect(ok).toEqual({
      ok: true,
      data: {
        total: 100,
        scanned: 100,
        rated: 85,
        items: [],
        nextOffset: 100,
        done: true,
        accessDenied: false,
      },
    });

    const bad = validateExecuteScanBatchResponse({ total: -1 });
    expect(bad.ok).toBe(false);
  });
});
