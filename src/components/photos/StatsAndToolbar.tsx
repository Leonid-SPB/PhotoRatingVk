import { useEffect, useState } from 'react';
import { Banner, Button, Div, Footnote, Group, Input } from '@vkontakte/vkui';
import { Icon16Cancel, Icon20SlidersOutline, Icon20SortOutline } from '@vkontakte/icons';
import { APP_CONFIG } from '../../config/constants';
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
  isAndroid?: boolean;
  onChangeMinThreshold: (value: number | null) => void;
  onChangeFilter: (patch: Partial<PostScanFilter>) => void;
  onResetFilters: () => void;
  onToggleReverse: () => void;
  onOpenFilters: () => void;
  onRescanGlobal: () => void;
  onSelectTop10: () => void;
  onToggleSelectPage: () => void;
  onToggleSelectAll: () => void;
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
  isAndroid = false,
  onChangeMinThreshold,
  onChangeFilter,
  onResetFilters,
  onToggleReverse,
  onOpenFilters,
  onRescanGlobal,
  onSelectTop10,
  onToggleSelectPage,
  onToggleSelectAll,
  onClearSelection,
}: StatsAndToolbarProps) {
  const { t } = useI18n();

  const currentThreshold =
    displayMetric === 'engagement'
      ? postScanFilter.minEngagement
      : displayMetric === 'comments'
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

  const filterChips: Array<{ key: string; label: string; onClear: () => void }> = [];
  if (postScanFilter.minEngagement !== null && postScanFilter.minEngagement > 0) {
    filterChips.push({
      key: 'minEngagement',
      label: `⚡ ≥ ${postScanFilter.minEngagement}`,
      onClear: () => onChangeFilter({ minEngagement: null }),
    });
  }
  if (postScanFilter.minLikes !== null && postScanFilter.minLikes > 0) {
    filterChips.push({
      key: 'minLikes',
      label: `❤ ≥ ${postScanFilter.minLikes}`,
      onClear: () => onChangeFilter({ minLikes: null }),
    });
  }
  if (postScanFilter.minComments !== null && postScanFilter.minComments > 0) {
    filterChips.push({
      key: 'minComments',
      label: `💬 ≥ ${postScanFilter.minComments}`,
      onClear: () => onChangeFilter({ minComments: null }),
    });
  }
  if (postScanFilter.minReposts !== null && postScanFilter.minReposts > 0) {
    filterChips.push({
      key: 'minReposts',
      label: `📢 ≥ ${postScanFilter.minReposts}`,
      onClear: () => onChangeFilter({ minReposts: null }),
    });
  }
  if (postScanFilter.dateFrom || postScanFilter.dateTo) {
    filterChips.push({
      key: 'dates',
      label: `${postScanFilter.dateFrom ?? '…'} — ${postScanFilter.dateTo ?? '…'}`,
      onClear: () => onChangeFilter({ dateFrom: null, dateTo: null }),
    });
  }
  if (postScanFilter.textQuery.trim().length > 0) {
    filterChips.push({
      key: 'text',
      label: `"${postScanFilter.textQuery.trim()}"`,
      onClear: () => onChangeFilter({ textQuery: '' }),
    });
  }
  if (postScanFilter.albumId !== null) {
    const albumName = snapshot.albumTitleMap[postScanFilter.albumId] ?? `#${postScanFilter.albumId}`;
    filterChips.push({
      key: 'album',
      label: `${t('albumLabel')}: ${albumName}`,
      onClear: () => onChangeFilter({ albumId: null }),
    });
  }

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
        <div className={`pr-stats-pills${isAndroid ? ' pr-stats-pills--android' : ''}`}>
          <Footnote>
            {t(isAndroid ? 'statsScannedShort' : 'statsScanned')}:{' '}
            <strong>{snapshot.scannedPhotosCount}</strong>
            {snapshot.scannedPhotosCount !== snapshot.totalPhotosInScope &&
              ` / ${snapshot.totalPhotosInScope}`}
          </Footnote>
          <Footnote>
            {t('statsRated')}: <strong>{snapshot.ratedPhotosCount}</strong>
          </Footnote>
          <Footnote>
            {t('statsShown')}: <strong>{shownCount}</strong>
          </Footnote>
        </div>

        <div className="pr-toolbar-controls">
          {displayMetric !== 'date' && (
            <label className="pr-threshold-field" title={t('tooltipMinThreshold')}>
              <Footnote>{t('minThresholdLabel')}</Footnote>
              <div className="pr-threshold-input">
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
            title={t('tooltipFiltersBtn')}
            onClick={onOpenFilters}
          >
            {t('filtersBtn')}
            {activeFiltersCount > 0 ? ` (${activeFiltersCount})` : ''}
          </Button>

          <Button
            size="s"
            mode={reverseOrder ? 'primary' : 'secondary'}
            before={<Icon20SortOutline />}
            title={t('tooltipReverseOrder')}
            onClick={onToggleReverse}
          >
            {t('reverseOrderBtn')}
          </Button>
        </div>
      </Div>

      {filterChips.length > 0 && (
        <Div className="pr-filter-chips-bar">
          {filterChips.map((chip) => (
            <button
              key={chip.key}
              type="button"
              className="pr-filter-chip"
              title={t('filterResetBtn')}
              onClick={chip.onClear}
            >
              <span>{chip.label}</span>
              <Icon16Cancel width={14} height={14} />
            </button>
          ))}
          <Button size="s" mode="tertiary" onClick={onResetFilters}>
            {t('filterResetBtn')}
          </Button>
        </Div>
      )}

      <Div className="pr-selection-bar">
        <div className="pr-inline-actions">
          <Button
            size="s"
            mode="secondary"
            disabled={shownCount === 0}
            title={t('tooltipSelectTop10')}
            onClick={onSelectTop10}
          >
            {t('selectTop10Btn')}
          </Button>
          <Button
            size="s"
            mode="secondary"
            disabled={shownCount === 0}
            title={t('tooltipSelectPage')}
            onClick={onToggleSelectPage}
          >
            {t('selectPageBtn')}
          </Button>
          {shownCount > APP_CONFIG.PHOTOS_PER_PAGE && (
            <Button
              size="s"
              mode="secondary"
              title={t('tooltipSelectAll')}
              onClick={onToggleSelectAll}
            >
              {t('selectAllBtn')} ({shownCount})
            </Button>
          )}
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
