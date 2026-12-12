import { useEffect, useState } from 'react';
import { Banner, Button, Div, Footnote, Group, Input } from '@vkontakte/vkui';
import { Icon20SlidersOutline, Icon20SortOutline } from '@vkontakte/icons';
import type { PostScanFilter, RankingMetric, RatingResultSnapshot } from '../../domain/types';
import { countActivePostScanFilters } from '../../domain/ranking';
import { useI18n } from '../../i18n';

interface StatsAndToolbarProps {
  snapshot: RatingResultSnapshot;
  shownCount: number;
  selectedCount: number;
  displayMetric: RankingMetric;
  reverseOrder: boolean;
  postScanFilter: PostScanFilter;
  busy: boolean;
  onChangeMinThreshold: (value: number | null) => void;
  onToggleReverse: () => void;
  onOpenFilters: () => void;
  onRescanGlobal: () => void;
  onSelectTop10: () => void;
  onToggleSelectPage: () => void;
  onClearSelection: () => void;
}

export function StatsAndToolbar({
  snapshot,
  shownCount,
  selectedCount,
  displayMetric,
  reverseOrder,
  postScanFilter,
  busy,
  onChangeMinThreshold,
  onToggleReverse,
  onOpenFilters,
  onRescanGlobal,
  onSelectTop10,
  onToggleSelectPage,
  onClearSelection,
}: StatsAndToolbarProps) {
  const { t } = useI18n();

  const currentThreshold =
    displayMetric === 'comments'
      ? postScanFilter.minComments
      : displayMetric === 'reposts'
        ? postScanFilter.minReposts
        : postScanFilter.minLikes;

  const [thresholdDraft, setThresholdDraft] = useState(
    currentThreshold === null ? '' : String(currentThreshold),
  );

  useEffect(() => {
    setThresholdDraft(currentThreshold === null ? '' : String(currentThreshold));
  }, [currentThreshold]);

  useEffect(() => {
    const trimmed = thresholdDraft.trim();
    const parsed = trimmed === '' ? null : Number.parseInt(trimmed, 10);
    const normalized =
      parsed !== null && Number.isFinite(parsed) && parsed >= 0 ? parsed : null;
    if (normalized === currentThreshold) return;

    const timer = setTimeout(() => {
      onChangeMinThreshold(normalized);
    }, 300);
    return () => clearTimeout(timer);
  }, [thresholdDraft, currentThreshold, onChangeMinThreshold]);

  const activeFiltersCount = countActivePostScanFilters(postScanFilter);
  const showRescanBanner =
    snapshot.wasServerPruned && snapshot.metric !== displayMetric && !busy;

  return (
    <Group>
      {snapshot.isPartial && (
        <Banner
          title={t('partialBannerTitle')}
          subtitle={`${t('statsScanned')}: ${snapshot.scannedPhotosCount} / ${snapshot.totalPhotosInScope}`}
        />
      )}

      {showRescanBanner && (
        <Banner
          title={t('rescanHintTitle')}
          subtitle={t('rescanHintText')}
          actions={
            <Button size="s" onClick={onRescanGlobal}>
              {t('rescanHintBtn')}
            </Button>
          }
        />
      )}

      <Div className="pr-stats-toolbar">
        <div className="pr-stats-pills">
          <Footnote>
            {t('statsScanned')}: <strong>{snapshot.scannedPhotosCount}</strong> /{' '}
            {snapshot.totalPhotosInScope}
          </Footnote>
          <Footnote>
            {t('statsRated')}: <strong>{snapshot.ratedPhotosCount}</strong>
          </Footnote>
          <Footnote>
            {t('statsShown')}: <strong>{shownCount}</strong>
          </Footnote>
        </div>

        <div className="pr-toolbar-controls">
          {displayMetric !== 'date' && displayMetric !== 'engagement' && (
            <label className="pr-threshold-field">
              <Footnote>{t('minThresholdLabel')}</Footnote>
              <div style={{ width: 88 }}>
                <Input
                  type="number"
                  min={0}
                  value={thresholdDraft}
                  placeholder="1"
                  onChange={(e) => setThresholdDraft(e.target.value)}
                />
              </div>
            </label>
          )}

          <Button
            size="s"
            mode={activeFiltersCount > 0 ? 'primary' : 'secondary'}
            before={<Icon20SlidersOutline />}
            onClick={onOpenFilters}
          >
            {t('filtersBtn')}
            {activeFiltersCount > 0 ? ` (${activeFiltersCount})` : ''}
          </Button>

          <Button
            size="s"
            mode={reverseOrder ? 'primary' : 'secondary'}
            before={<Icon20SortOutline />}
            onClick={onToggleReverse}
          >
            {t('reverseOrderBtn')}
          </Button>
        </div>
      </Div>

      <Div className="pr-selection-bar">
        <div className="pr-inline-actions">
          <Button size="s" mode="secondary" disabled={shownCount === 0} onClick={onSelectTop10}>
            {t('selectTop10Btn')}
          </Button>
          <Button size="s" mode="secondary" disabled={shownCount === 0} onClick={onToggleSelectPage}>
            {t('selectPageBtn')}
          </Button>
          {selectedCount > 0 && (
            <Button size="s" mode="tertiary" onClick={onClearSelection}>
              {t('selectClearBtn')}
            </Button>
          )}
        </div>

        <Footnote className="pr-muted">
          {t('selectedCountLabel')}: <strong>{selectedCount}</strong>
        </Footnote>
      </Div>
    </Group>
  );
}
