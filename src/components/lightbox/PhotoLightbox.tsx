import { useEffect, useMemo, useState } from 'react';
import Lightbox from 'yet-another-react-lightbox';
import Slideshow from 'yet-another-react-lightbox/plugins/slideshow';
import Zoom from 'yet-another-react-lightbox/plugins/zoom';
import 'yet-another-react-lightbox/styles.css';
import {
  formatPhotoDate,
  getOriginalPhotoUrl,
  getPhotoFullUrl,
  getPhotoMaxResolution,
  photoCanonicalKey,
} from '../../domain/photos';
import type { VkPhoto } from '../../domain/types';
import { useI18n } from '../../i18n';

interface PhotoLightboxProps {
  open: boolean;
  index: number;
  startRank: number;
  photos: VkPhoto[];
  selectedPhotoKeys: string[];
  albumTitleMap: Record<number, string>;
  isAndroid?: boolean;
  onClose: () => void;
  onToggleSelect: (photo: VkPhoto, pageIndex: number) => void;
  onSharePhotoToStory: (photo: VkPhoto, rank: number) => void;
  onOpenOriginalLink: (url: string) => void;
}

interface LightboxUnavailableCardProps {
  photo: VkPhoto | null;
  title: string;
  description: string;
  openOriginalLabel: string;
  onOpenOriginalLink: (url: string) => void;
}

function LightboxUnavailableCard({
  photo,
  title,
  description,
  openOriginalLabel,
  onOpenOriginalLink,
}: LightboxUnavailableCardProps) {
  const originalUrl = photo ? getOriginalPhotoUrl(photo) : null;

  return (
    <div className="pr-lightbox-unavailable" role="img" aria-label={title}>
      <div className="pr-lightbox-unavailable-title">{title}</div>
      <div className="pr-lightbox-unavailable-desc">{description}</div>
      {photo && <div className="pr-lightbox-unavailable-id">#{photo.id}</div>}
      {originalUrl && (
        <button
          type="button"
          className="pr-lightbox-unavailable-btn"
          onClick={(e) => {
            e.stopPropagation();
            onOpenOriginalLink(originalUrl);
          }}
        >
          {openOriginalLabel}
        </button>
      )}
    </div>
  );
}

export function PhotoLightbox({
  open,
  index,
  startRank,
  photos,
  selectedPhotoKeys,
  albumTitleMap,
  isAndroid = false,
  onClose,
  onToggleSelect,
  onSharePhotoToStory,
  onOpenOriginalLink,
}: PhotoLightboxProps) {
  const { t } = useI18n();
  const [currentIdx, setCurrentIdx] = useState(index);

  useEffect(() => {
    setCurrentIdx(index);
  }, [index, open]);

  const selectedSet = useMemo(() => new Set(selectedPhotoKeys), [selectedPhotoKeys]);
  const activePhoto = photos[currentIdx] ?? null;
  const isSelected = activePhoto ? selectedSet.has(photoCanonicalKey(activePhoto)) : false;

  // Space hotkey toggles selection of the currently viewed photo
  useEffect(() => {
    if (!open || !activePhoto) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.code === 'Space' || e.key === ' ') {
        e.preventDefault();
        e.stopPropagation();
        onToggleSelect(activePhoto, currentIdx);
      }
    };

    window.addEventListener('keydown', handleKeyDown, true);
    return () => {
      window.removeEventListener('keydown', handleKeyDown, true);
    };
  }, [open, activePhoto, currentIdx, onToggleSelect]);

  const slides = useMemo(
    () =>
      photos.map((photo, slideIdx) => {
        const res = getPhotoMaxResolution(photo);
        return {
          src: getPhotoFullUrl(photo),
          alt: photo.text || `Photo #${startRank + slideIdx}`,
          width: res.width || undefined,
          height: res.height || undefined,
          photo,
          slideIdx,
        };
      }),
    [photos, startRank],
  );

  if (!open || photos.length === 0) {
    return null;
  }

  return (
    <Lightbox
      className={isAndroid ? 'pr-lightbox pr-lightbox--android' : 'pr-lightbox'}
      open={open}
      close={onClose}
      index={index}
      slides={slides}
      plugins={[Zoom, Slideshow]}
      zoom={{ maxZoomPixelRatio: 3, scrollToZoom: true }}
      slideshow={{ delay: 5000 }}
      carousel={{ finite: true }}
      controller={{ closeOnBackdropClick: true }}
      labels={{
        Previous: t('lightboxPrev'),
        Next: t('lightboxNext'),
        Close: t('lightboxClose'),
        Play: t('lightboxPlay'),
        Pause: t('lightboxPause'),
        'Zoom in': t('lightboxZoomIn'),
        'Zoom out': t('lightboxZoomOut'),
      }}
      on={{
        view: ({ index: nextIdx }) => setCurrentIdx(nextIdx),
      }}
      toolbar={{
        buttons: [
          activePhoto ? (
            <button
              key="pr-select-toggle"
              type="button"
              className={`pr-lightbox-btn${isSelected ? ' pr-lightbox-btn--selected' : ''}`}
              aria-pressed={isSelected}
              title={t('lightboxSpaceHint')}
              onClick={() => onToggleSelect(activePhoto, currentIdx)}
            >
              {isSelected ? `✓ ${t('lightboxSelected')}` : t('lightboxSelect')}
            </button>
          ) : null,
          activePhoto ? (
            <button
              key="pr-story-btn"
              type="button"
              className="pr-lightbox-btn"
              onClick={() => onSharePhotoToStory(activePhoto, startRank + currentIdx)}
            >
              {t('shareStory')}
            </button>
          ) : null,
          ...(!isAndroid ? (['zoom'] as const) : []),
          'slideshow',
          'close',
        ],
      }}
      render={{
        ...(isAndroid ? { buttonZoom: () => null } : {}),
        iconError: () => (
          <LightboxUnavailableCard
            photo={activePhoto}
            title={t('photoPreviewUnavailable')}
            description={t('lightboxUnavailableDesc')}
            openOriginalLabel={t('lightboxOpenOriginal')}
            onOpenOriginalLink={onOpenOriginalLink}
          />
        ),
        slideFooter: ({ slide }) => {
          const typed = slide as (typeof slides)[number];
          const photo = typed.photo;
          const slideIdx = typed.slideIdx;
          if (!photo) return null;
          const rank = startRank + slideIdx;
          const albumName = albumTitleMap[photo.album_id] ?? '';
          const maxRes = getPhotoMaxResolution(photo);
          const originalUrl = getOriginalPhotoUrl(photo);

          return (
            <div className="pr-lightbox-footer">
              <div className="pr-lightbox-meta-row">
                <span>
                  #{rank} ({slideIdx + 1}/{photos.length}) · ❤ {photo.likes.count} · 💬{' '}
                  {photo.comments.count} · 📢 {photo.reposts.count}
                </span>
                <button
                  type="button"
                  className="pr-lightbox-orig-link"
                  onClick={() => onOpenOriginalLink(originalUrl)}
                >
                  {t('lightboxOpenOriginal')}
                </button>
              </div>
              <div className="pr-lightbox-meta-sub">
                {albumName ? (
                  <span>
                    {t('albumLabel')}: {albumName} ·{' '}
                  </span>
                ) : null}
                <span>{formatPhotoDate(photo.date)}</span>
                {maxRes.width > 0 ? (
                  <span>
                    {' '}
                    · {maxRes.width}×{maxRes.height}
                  </span>
                ) : null}
              </div>
              {photo.text ? <div className="pr-lightbox-caption">{photo.text}</div> : null}
            </div>
          );
        },
      }}
    />
  );
}
