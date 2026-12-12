import { useMemo } from 'react';
import { Button, Group, Placeholder } from '@vkontakte/vkui';
import { Icon56LikeOutline } from '@vkontakte/icons';
import { photoCanonicalKey } from '../../domain/photos';
import type { RankingMetric, VkPhoto } from '../../domain/types';
import { useI18n } from '../../i18n';
import { PhotoCard } from './PhotoCard';

interface PhotoGridProps {
  hasResult: boolean;
  totalPhotosInResult: number;
  pagePhotos: VkPhoto[];
  startIndex: number;
  metric: RankingMetric;
  albumTitleMap: Record<number, string>;
  selectedPhotoKeys: string[];
  onOpenLightbox: (photo: VkPhoto, pageIndex: number) => void;
  onToggleSelect: (photo: VkPhoto, pageIndex: number, shiftKey: boolean) => void;
  onResetFilters: () => void;
}

export function PhotoGrid({
  hasResult,
  totalPhotosInResult,
  pagePhotos,
  startIndex,
  metric,
  albumTitleMap,
  selectedPhotoKeys,
  onOpenLightbox,
  onToggleSelect,
  onResetFilters,
}: PhotoGridProps) {
  const { t } = useI18n();

  const selectedSet = useMemo(() => new Set(selectedPhotoKeys), [selectedPhotoKeys]);

  if (!hasResult) {
    return (
      <Group>
        <Placeholder icon={<Icon56LikeOutline />} title={t('emptyInitialTitle')}>
          {t('emptyInitialText')}
        </Placeholder>
      </Group>
    );
  }

  if (totalPhotosInResult === 0) {
    return (
      <Group>
        <Placeholder title={t('emptyNoRatedTitle')}>{t('emptyNoRatedText')}</Placeholder>
      </Group>
    );
  }

  if (pagePhotos.length === 0) {
    return (
      <Group>
        <Placeholder
          title={t('emptyFilteredTitle')}
          action={
            <Button size="m" mode="secondary" onClick={onResetFilters}>
              {t('filterResetBtn')}
            </Button>
          }
        >
          {t('emptyFilteredText')}
        </Placeholder>
      </Group>
    );
  }

  return (
    <Group>
      <div className="pr-photo-grid">
        {pagePhotos.map((photo, idx) => {
          const key = photoCanonicalKey(photo);
          return (
            <PhotoCard
              key={key}
              photo={photo}
              rank={startIndex + idx + 1}
              pageIndex={idx}
              metric={metric}
              albumTitle={albumTitleMap[photo.album_id]}
              selected={selectedSet.has(key)}
              onOpenLightbox={onOpenLightbox}
              onToggleSelect={onToggleSelect}
            />
          );
        })}
      </div>
    </Group>
  );
}
