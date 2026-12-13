import { describe, expect, it } from 'vitest';
import { createMockVkBridge } from '../platform/mockBridge';
import { groupRecordToTarget, VkApiEndpoints } from './endpoints';
import { RateLimiter } from './rateLimiter';
import { ReliableVkApiClient } from './vkClient';

function createTestEndpoints(userId = 100001) {
  const bridge = createMockVkBridge(userId);
  const client = new ReliableVkApiClient({
    bridge,
    accessToken: 'mock_token',
    rateLimiter: new RateLimiter({ maxCallsPerWindow: 100, windowMs: 1000, minSpacingMs: 0 }),
  });
  return { bridge, client, endpoints: new VkApiEndpoints(client) };
}

describe('VkApiEndpoints integration (MockVkBridge)', () => {
  it('loads self, friends, and communities while filtering out deactivated entries', async () => {
    const { endpoints } = createTestEndpoints(100001);

    const self = await endpoints.getUser(100001, {}, true);
    expect(self?.isSelf).toBe(true);
    expect(self?.ownerId).toBe(100001);
    expect(self?.firstNameGen).toBe('Алексея');

    const friends = await endpoints.getAllFriends(100001);
    expect(friends.some((f) => f.screenName === 'deleted_user')).toBe(false);
    expect(friends.some((f) => f.screenName === 'durov')).toBe(true);

    const communities = await endpoints.getAllCommunities(100001);
    expect(communities.some((c) => c.screenName === 'banned_club')).toBe(false);
    expect(communities.find((c) => c.screenName === 'tproger')?.communitySubtype).toBe('page');
    expect(communities.find((c) => c.screenName === 'vk_fest_event')?.communitySubtype).toBe(
      'event',
    );
  });

  it('resolves full VK URLs, numeric IDs, vanity screen names, events, and returns null on missing/deactivated', async () => {
    const { endpoints } = createTestEndpoints(100001);

    const byUrl = await endpoints.resolveTarget('https://vk.ru/tproger');
    expect(byUrl?.ownerId).toBe(-30666517);
    expect(byUrl?.communitySubtype).toBe('page');

    const byEvent = await endpoints.resolveTarget('vk_fest_event');
    expect(byEvent?.ownerId).toBe(-90001234);
    expect(byEvent?.communitySubtype).toBe('event');

    const byNumeric = await endpoints.resolveTarget('-45558877');
    expect(byNumeric?.ownerId).toBe(-45558877);

    expect(await endpoints.resolveTarget('unknown_handle_xyz')).toBeNull();
    expect(await endpoints.resolveTarget('deleted_user')).toBeNull();
  });

  it('lists regular community albums (fixing legacy bug #2) and handles private profiles gracefully', async () => {
    const { endpoints } = createTestEndpoints(100001);

    const groupAlbums = await endpoints.getAlbums(-30666517);
    expect(groupAlbums.some((a) => a.id === 401)).toBe(true);
    expect(groupAlbums.some((a) => a.id === -7)).toBe(true);

    const closedAlbums = await endpoints.getAlbums(200003, { ignoreAccessDenied: true });
    expect(closedAlbums).toEqual([]);

    const savedOtherCount = await endpoints.getAlbumPhotoCount(1, 'saved', {
      ignoreAccessDenied: true,
    });
    expect(savedOtherCount).toBe(0);
  });

  it('scans photos via multi-chunk execute batches', async () => {
    const { endpoints } = createTestEndpoints(100001);

    const batch = await endpoints.scanAllPhotosBatch({
      ownerId: 100001,
      startOffset: 0,
      chunks: 3,
    });
    expect(batch.total).toBe(38);
    expect(batch.scanned).toBe(38);
    expect(batch.done).toBe(true);
    expect(batch.items).toHaveLength(38);

    const wallBatch = await endpoints.scanAlbumPhotosBatch({
      ownerId: -30666517,
      albumId: 'wall',
      startOffset: 0,
      chunks: 3,
    });
    expect(wallBatch.total).toBe(24);
    expect(wallBatch.done).toBe(true);
  });

  it('marks closed communities accessible when user is a member (is_member: 1)', () => {
    const memberClosed = groupRecordToTarget({
      id: 555,
      name: 'Private Club',
      screen_name: 'private_club',
      type: 'group',
      is_closed: 1,
      is_member: 1,
    });
    expect(memberClosed.isClosed).toBe(true);
    expect(memberClosed.canAccessClosed).toBe(true);

    const nonMemberClosed = groupRecordToTarget({
      id: 556,
      name: 'Locked Club',
      screen_name: 'locked_club',
      type: 'group',
      is_closed: 1,
      is_member: 0,
    });
    expect(nonMemberClosed.isClosed).toBe(true);
    expect(nonMemberClosed.canAccessClosed).toBe(false);
  });
});
