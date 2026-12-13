import { describe, expect, it } from 'vitest';
import type { RatingTarget, VkPhoto } from './types';
import { buildWallPostPayload } from './wallPostBuilder';

function makePhoto(id: number): VkPhoto {
  return {
    id,
    album_id: 101,
    owner_id: 100,
    date: 1735689600,
    text: '',
    sizes: [],
    likes: { count: 100 - id },
    comments: { count: 2 },
    reposts: { count: 1 },
  };
}

describe('wallPostBuilder', () => {
  it('formats grammar-aware RU/EN messages for self, user (genitive), and community subtypes', () => {
    const photos = Array.from({ length: 12 }, (_, i) => makePhoto(i + 1));
    const url = 'https://vk.ru/app54931713#uidGid=durov&albumId=0';

    const selfTarget: RatingTarget = {
      ownerId: 100,
      entityType: 'user',
      screenName: 'id100',
      title: 'Алексей',
      isSelf: true,
    };
    const selfPost = buildWallPostPayload({
      target: selfTarget,
      selectedPhotos: [],
      filteredPhotos: photos,
      deepLinkUrl: url,
      lang: 'ru',
    });
    expect(selfPost.attachedCount).toBe(10);
    expect(selfPost.usedSelection).toBe(false);
    expect(selfPost.truncatedFromCount).toBeNull();
    expect(selfPost.params.message).toContain('мои лучшие фотографии');
    expect(selfPost.params.attachments?.split(',')).toHaveLength(10);

    const userTarget: RatingTarget = {
      ownerId: 1,
      entityType: 'user',
      screenName: 'durov',
      title: 'Павел Дуров',
      firstNameGen: 'Павла',
      lastNameGen: 'Дурова',
    };
    const userPost = buildWallPostPayload({
      target: userTarget,
      selectedPhotos: photos.slice(0, 12),
      filteredPhotos: photos,
      deepLinkUrl: url,
      lang: 'ru',
    });
    expect(userPost.attachedCount).toBe(10);
    expect(userPost.truncatedFromCount).toBe(12);
    expect(userPost.params.message).toContain('Павла Дурова');

    const eventTarget: RatingTarget = {
      ownerId: -90001234,
      entityType: 'community',
      communitySubtype: 'event',
      screenName: 'vk_fest',
      title: 'VK Fest',
    };
    const eventRu = buildWallPostPayload({
      target: eventTarget,
      selectedPhotos: photos.slice(0, 3),
      filteredPhotos: photos,
      deepLinkUrl: url,
      lang: 'ru',
    });
    expect(eventRu.params.message).toContain('с мероприятия «VK Fest»');
    expect(eventRu.attachedCount).toBe(3);

    const eventEn = buildWallPostPayload({
      target: eventTarget,
      selectedPhotos: photos.slice(0, 3),
      filteredPhotos: photos,
      deepLinkUrl: url,
      lang: 'en',
    });
    expect(eventEn.params.message).toContain('event "VK Fest"');
  });
});
