import { APP_CONFIG } from '../config/constants';
import type { RatingTarget, VkPhoto } from './types';
import type { AppLanguage } from '../i18n/detect';
import type { WallPostBoxParams } from '../platform/vkBridge';

export interface BuildWallPostInput {
  target: RatingTarget;
  selectedPhotos: VkPhoto[];
  filteredPhotos: VkPhoto[];
  deepLinkUrl: string;
  lang: AppLanguage;
}

export interface BuiltWallPost {
  params: WallPostBoxParams;
  attachedCount: number;
  usedSelection: boolean;
  truncatedFromCount: number | null;
}

export function buildWallPostMessage(
  target: RatingTarget,
  deepLinkUrl: string,
  lang: AppLanguage,
): string {
  let intro: string;

  if (lang === 'en') {
    if (target.isSelf) {
      intro = 'Check out my top-rated photos in "Photo Rating 3.0"!';
    } else if (target.entityType === 'user') {
      intro = `Check out ${target.title}'s top-rated photos in "Photo Rating 3.0"!`;
    } else {
      const kind =
        target.communitySubtype === 'page'
          ? 'public page'
          : target.communitySubtype === 'event'
            ? 'event'
            : 'community';
      intro = `Check out top-rated photos of ${kind} "${target.title}" in "Photo Rating 3.0"!`;
    }
  } else {
    if (target.isSelf) {
      intro = 'Оцени мои лучшие фотографии в приложении «Рейтинг фото»!';
    } else if (target.entityType === 'user') {
      const genitive = [target.firstNameGen, target.lastNameGen]
        .filter((s): s is string => Boolean(s && s.trim()))
        .join(' ')
        .trim();
      const name = genitive || target.title;
      intro = `Оцени лучшие фотографии ${name} в приложении «Рейтинг фото»!`;
    } else {
      const kind =
        target.communitySubtype === 'page'
          ? 'паблика'
          : target.communitySubtype === 'event'
            ? 'с мероприятия'
            : 'группы';
      intro = `Оцени лучшие фотографии ${kind} «${target.title}» в приложении «Рейтинг фото»!`;
    }
  }

  return `${intro}\n${deepLinkUrl}`;
}

export function buildWallPostPayload(input: BuildWallPostInput): BuiltWallPost {
  const maxPhotos = APP_CONFIG.WALL_POST_MAX_PHOTOS;
  const usedSelection = input.selectedPhotos.length > 0;
  const sourceList = usedSelection ? input.selectedPhotos : input.filteredPhotos;
  const chosen = sourceList.slice(0, maxPhotos);
  const truncatedFromCount =
    usedSelection && input.selectedPhotos.length > maxPhotos
      ? input.selectedPhotos.length
      : null;

  const attachments = chosen.map((p) => `photo${p.owner_id}_${p.id}`).join(',');
  const message = buildWallPostMessage(input.target, input.deepLinkUrl, input.lang);

  return {
    params: {
      message,
      attachments: attachments || undefined,
    },
    attachedCount: chosen.length,
    usedSelection,
    truncatedFromCount,
  };
}
