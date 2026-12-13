import { memo, useEffect, useMemo, useRef, useState } from 'react';
import { Icon20CheckBoxOff, Icon20CheckBoxOn } from '@vkontakte/icons';
import { APP_CONFIG } from '../../config/constants';
import { getThumbnailCandidateUrls } from '../../domain/photos';
import { getPhotoScore } from '../../domain/ranking';
import type { RankingMetric, VkPhoto } from '../../domain/types';
import { useI18n } from '../../i18n';

const LONG_PRESS_MS = 450;
const MOVE_TOLERANCE_PX = 10;
const MAX_RETRY_PER_PRIMARY = 2;

interface PhotoCardProps {
  photo: VkPhoto;
  rank: number;
  pageIndex: number;
  metric: RankingMetric;
  albumTitle?: string;
  selected: boolean;
  onOpenLightbox: (photo: VkPhoto, pageIndex: number) => void;
  onToggleSelect: (photo: VkPhoto, pageIndex: number, shiftKey: boolean) => void;
}

function formatMetricBadge(photo: VkPhoto, metric: RankingMetric): string {
  const score = getPhotoScore(photo, metric);
  switch (metric) {
    case 'likes':
      return `❤ ${score}`;
    case 'comments':
      return `💬 ${score}`;
    case 'reposts':
      return `📢 ${score}`;
    case 'engagement':
      return `⚡ ${score}`;
    case 'date': {
      if (!score) return '';
      const d = new Date(score * 1000);
      const pad = (n: number) => String(n).padStart(2, '0');
      return `${d.getFullYear()}.${pad(d.getMonth() + 1)}.${pad(d.getDate())}`;
    }
  }
}

export const PhotoCard = memo(function PhotoCard({
  photo,
  rank,
  pageIndex,
  metric,
  albumTitle,
  selected,
  onOpenLightbox,
  onToggleSelect,
}: PhotoCardProps) {
  const { t } = useI18n();
  const preferHiDpi = typeof window !== 'undefined' && (window.devicePixelRatio ?? 1) > 1.25;
  const candidateUrls = useMemo(
    () => getThumbnailCandidateUrls(photo, preferHiDpi),
    [photo, preferHiDpi],
  );
  const [candidateIdx, setCandidateIdx] = useState(0);
  const [retryAttempt, setRetryAttempt] = useState(0);
  const retryTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const longPressTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const touchStart = useRef<{ x: number; y: number } | null>(null);
  const longPressFired = useRef(false);

  useEffect(() => {
    setCandidateIdx(0);
    setRetryAttempt(0);
    if (retryTimerRef.current) {
      clearTimeout(retryTimerRef.current);
      retryTimerRef.current = null;
    }
  }, [photo]);

  useEffect(() => {
    return () => {
      if (longPressTimer.current) {
        clearTimeout(longPressTimer.current);
      }
      if (retryTimerRef.current) {
        clearTimeout(retryTimerRef.current);
      }
    };
  }, []);

  const imgSrc = candidateUrls[candidateIdx] ?? APP_CONFIG.FALLBACK_THUMB_URL;

  const clearLongPress = () => {
    if (longPressTimer.current) {
      clearTimeout(longPressTimer.current);
      longPressTimer.current = null;
    }
    touchStart.current = null;
  };

  const tooltip = [albumTitle, photo.text.trim().slice(0, 140)].filter(Boolean).join(' — ');
  const badgeText = formatMetricBadge(photo, metric);

  return (
    <div
      className={`pr-photo-card${selected ? ' pr-photo-card--selected' : ''}`}
      title={tooltip || undefined}
      data-photo-id={photo.id}
    >
      <button
        type="button"
        className="pr-photo-open-btn"
        aria-label={`${t('openPhotoAria')} #${rank}`}
        onClick={() => {
          if (longPressFired.current) {
            longPressFired.current = false;
            return;
          }
          onOpenLightbox(photo, pageIndex);
        }}
        onTouchStart={(e) => {
          if (e.touches.length !== 1) return;
          const touch = e.touches[0];
          if (!touch) return;
          longPressFired.current = false;
          clearLongPress();
          touchStart.current = { x: touch.clientX, y: touch.clientY };
          longPressTimer.current = setTimeout(() => {
            longPressTimer.current = null;
            longPressFired.current = true;
            onToggleSelect(photo, pageIndex, false);
          }, LONG_PRESS_MS);
        }}
        onTouchMove={(e) => {
          const start = touchStart.current;
          const touch = e.touches[0];
          if (!start || !touch) return;
          if (
            Math.abs(touch.clientX - start.x) > MOVE_TOLERANCE_PX ||
            Math.abs(touch.clientY - start.y) > MOVE_TOLERANCE_PX
          ) {
            clearLongPress();
          }
        }}
        onTouchEnd={clearLongPress}
        onTouchCancel={clearLongPress}
      >
        <img
          key={`${candidateIdx}:${retryAttempt}`}
          src={imgSrc}
          alt={photo.text.trim() || `#${rank}`}
          loading="lazy"
          decoding="async"
          className="pr-photo-img"
          onError={() => {
            if (imgSrc === APP_CONFIG.FALLBACK_THUMB_URL) {
              return;
            }
            if (candidateIdx + 1 < candidateUrls.length) {
              setCandidateIdx((idx) => idx + 1);
              return;
            }
            if (retryAttempt < MAX_RETRY_PER_PRIMARY) {
              const nextAttempt = retryAttempt + 1;
              if (retryTimerRef.current) {
                clearTimeout(retryTimerRef.current);
              }
              retryTimerRef.current = setTimeout(() => {
                retryTimerRef.current = null;
                setCandidateIdx(0);
                setRetryAttempt(nextAttempt);
              }, 400 * nextAttempt);
            } else {
              setCandidateIdx(candidateUrls.length);
            }
          }}
        />
      </button>

      <span className="pr-photo-badge" aria-hidden="true">
        #{rank}
        {badgeText ? ` · ${badgeText}` : ''}
      </span>

      <button
        type="button"
        role="checkbox"
        aria-checked={selected}
        aria-label={`${t('selectPhotoAria')} #${rank}`}
        className={`pr-photo-select-btn${selected ? ' pr-photo-select-btn--active' : ''}`}
        onClick={(e) => {
          e.stopPropagation();
          onToggleSelect(photo, pageIndex, e.shiftKey);
        }}
      >
        {selected ? <Icon20CheckBoxOn width={22} height={22} /> : <Icon20CheckBoxOff width={22} height={22} />}
      </button>
    </div>
  );
});
