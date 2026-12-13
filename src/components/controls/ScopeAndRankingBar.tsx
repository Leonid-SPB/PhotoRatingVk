import { useState } from 'react';
import {
  Button,
  ButtonGroup,
  Checkbox,
  Div,
  Footnote,
  FormItem,
  Group,
  IconButton,
  Input,
  Select,
  Spinner,
} from '@vkontakte/vkui';
import {
  Icon20RefreshOutline,
  Icon24ChevronDown,
  Icon24ChevronUp,
} from '@vkontakte/icons';
import type {
  PreScanFilter,
  RankingMetric,
  RatingTarget,
  ServiceAlbumToggles,
  TopNLimit,
  VkAlbum,
} from '../../domain/types';
import { useI18n } from '../../i18n';

interface ScopeAndRankingBarProps {
  target: RatingTarget | null;
  albums: VkAlbum[];
  albumsLoading: boolean;
  selectedAlbumId: 'all' | number;
  rankingMetric: RankingMetric;
  topN: TopNLimit;
  serviceAlbums: ServiceAlbumToggles;
  preScanFilter: PreScanFilter;
  busy: boolean;
  isAndroid?: boolean;
  onSelectAlbum: (albumId: 'all' | number) => void;
  onRefreshAlbums: () => void;
  onChangeMetric: (metric: RankingMetric) => void;
  onChangeTopN: (topN: TopNLimit) => void;
  onChangeServiceAlbums: (patch: Partial<ServiceAlbumToggles>) => void;
  onChangePreScanFilter: (patch: Partial<PreScanFilter>) => void;
  onBuildRating: () => void;
}

function toIsoDate(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function ScopeAndRankingBar({
  target,
  albums,
  albumsLoading,
  selectedAlbumId,
  rankingMetric,
  topN,
  serviceAlbums,
  preScanFilter,
  busy,
  isAndroid = false,
  onSelectAlbum,
  onRefreshAlbums,
  onChangeMetric,
  onChangeTopN,
  onChangeServiceAlbums,
  onChangePreScanFilter,
  onBuildRating,
}: ScopeAndRankingBarProps) {
  const { t } = useI18n();
  const [optionsExpanded, setOptionsExpanded] = useState(
    Boolean(preScanFilter.dateFrom || preScanFilter.dateTo),
  );

  const isCommunity = (target?.ownerId ?? 0) < 0;
  const hasDatePreset = Boolean(preScanFilter.dateFrom || preScanFilter.dateTo);

  const albumOptions = [
    { label: `(${t('albumAll')})`, value: 'all' },
    ...albums.map((album) => ({
      label: `${album.title} (${album.size})`,
      value: String(album.id),
    })),
  ];

  const metricOptions: Array<{ label: string; value: RankingMetric }> = [
    { label: t('metricEngagement'), value: 'engagement' },
    { label: t('metricLikes'), value: 'likes' },
    { label: t('metricComments'), value: 'comments' },
    { label: t('metricReposts'), value: 'reposts' },
    { label: t('metricDate'), value: 'date' },
  ];

  const topNOptions: Array<{ label: string; value: string }> = [
    { label: '50', value: '50' },
    { label: '100', value: '100' },
    { label: '200', value: '200' },
    { label: '300', value: '300' },
    { label: '500', value: '500' },
    { label: '1 000', value: '1000' },
    { label: '5 000', value: '5000' },
    { label: '10 000', value: '10000' },
    { label: t('topNAll'), value: 'all' },
  ];

  const applyPreset = (preset: 'all' | 'this_year' | 'last_year' | '30d') => {
    const now = new Date();
    const year = now.getFullYear();
    if (preset === 'all') {
      onChangePreScanFilter({ dateFrom: null, dateTo: null });
    } else if (preset === 'this_year') {
      onChangePreScanFilter({ dateFrom: `${year}-01-01`, dateTo: `${year}-12-31` });
    } else if (preset === 'last_year') {
      onChangePreScanFilter({ dateFrom: `${year - 1}-01-01`, dateTo: `${year - 1}-12-31` });
    } else {
      const from = new Date(now.getTime() - 30 * 86400 * 1000);
      onChangePreScanFilter({ dateFrom: toIsoDate(from), dateTo: toIsoDate(now) });
    }
  };

  return (
    <Group>
      <div className="pr-controls-grid">
        <FormItem top={t('albumLabel')} className="pr-control-album" title={t('tooltipAlbumSelect')}>
          <div className="pr-inline-row">
            <div style={{ flex: 1, minWidth: 0 }}>
              <Select
                disabled={busy || albumsLoading || !target}
                value={selectedAlbumId === 'all' ? 'all' : String(selectedAlbumId)}
                options={albumOptions}
                onChange={(e) => {
                  const val = e.target.value;
                  onSelectAlbum(val === 'all' ? 'all' : Number(val));
                }}
              />
            </div>
            <IconButton
              label={albumsLoading ? t('loadingAlbums') : t('albumRefreshTitle')}
              title={albumsLoading ? t('loadingAlbums') : t('albumRefreshTitle')}
              disabled={busy || albumsLoading || !target}
              onClick={onRefreshAlbums}
            >
              {albumsLoading ? <Spinner size="s" /> : <Icon20RefreshOutline />}
            </IconButton>
          </div>
        </FormItem>

        <FormItem
          top={t('rankingMetricLabel')}
          className="pr-control-metric"
          title={t('tooltipMetricSelect')}
        >
          <Select
            disabled={busy}
            value={rankingMetric}
            options={metricOptions}
            onChange={(e) => onChangeMetric(e.target.value as RankingMetric)}
          />
        </FormItem>

        <FormItem top={t('topNLabel')} className="pr-control-topn" title={t('tooltipTopNSelect')}>
          <Select
            disabled={busy}
            value={String(topN)}
            options={topNOptions}
            onChange={(e) => {
              const v = e.target.value;
              onChangeTopN(v === 'all' ? 'all' : (Number(v) as TopNLimit));
            }}
          />
        </FormItem>

        <Div className="pr-control-cta">
          <Button
            size="l"
            stretched
            disabled={busy || !target}
            title={t('tooltipBuildRating')}
            onClick={onBuildRating}
          >
            {t('buildRating')}
          </Button>
        </Div>
      </div>

      {albumsLoading && (
        <Div className="pr-inline-status-bar" role="status" aria-live="polite">
          <Spinner size="s" />
          <div style={{ flex: 1, minWidth: 0 }}>
            <Footnote>{t('loadingAlbums')}</Footnote>
            <div className="pr-indeterminate-bar" style={{ marginTop: 4 }} />
          </div>
        </Div>
      )}

      <Div className="pr-options-toggle-row">
        <Button
          size="s"
          mode="tertiary"
          title={t('tooltipExtraOptions')}
          after={
            optionsExpanded ? (
              <Icon24ChevronUp width={18} height={18} />
            ) : (
              <Icon24ChevronDown width={18} height={18} />
            )
          }
          onClick={() => setOptionsExpanded((v) => !v)}
        >
          {t('preScanOptionsToggle')}
          {hasDatePreset ? ' •' : ''}
        </Button>
      </Div>

      {optionsExpanded && (
        <div className="pr-prescan-panel">
          {selectedAlbumId === 'all' && (
            <Div className="pr-service-toggles">
              <Footnote className="pr-section-label">{t('serviceAlbumsLabel')}</Footnote>
              <div className="pr-checkbox-row">
                <Checkbox
                  disabled={busy}
                  checked={serviceAlbums.wall}
                  title={t('tooltipServiceWall')}
                  onChange={(e) => onChangeServiceAlbums({ wall: e.target.checked })}
                >
                  {t('serviceAlbumWall')}
                </Checkbox>
                <Checkbox
                  disabled={busy}
                  checked={serviceAlbums.profile}
                  title={t('tooltipServiceProfile')}
                  onChange={(e) => onChangeServiceAlbums({ profile: e.target.checked })}
                >
                  {t('serviceAlbumProfile')}
                </Checkbox>
                {!isCommunity && (
                  <Checkbox
                    disabled={busy}
                    checked={serviceAlbums.saved}
                    title={t('tooltipServiceSaved')}
                    onChange={(e) => onChangeServiceAlbums({ saved: e.target.checked })}
                  >
                    {t('serviceAlbumSaved')}
                  </Checkbox>
                )}
              </div>
            </Div>
          )}

          <div className="pr-date-grid">
            <FormItem top={t('dateFromLabel')} title={t('tooltipDateFrom')}>
              <Input
                type="date"
                disabled={busy}
                value={preScanFilter.dateFrom ?? ''}
                onChange={(e) =>
                  onChangePreScanFilter({ dateFrom: e.target.value || null })
                }
              />
            </FormItem>
            <FormItem top={t('dateToLabel')} title={t('tooltipDateTo')}>
              <Input
                type="date"
                disabled={busy}
                value={preScanFilter.dateTo ?? ''}
                onChange={(e) =>
                  onChangePreScanFilter({ dateTo: e.target.value || null })
                }
              />
            </FormItem>
          </div>

          <Div>
            {isAndroid ? (
              <div className="pr-date-presets--android">
                <Button
                  size="s"
                  mode="secondary"
                  stretched
                  disabled={busy}
                  onClick={() => applyPreset('all')}
                >
                  {t('presetAllTime')}
                </Button>
                <Button
                  size="s"
                  mode="secondary"
                  stretched
                  disabled={busy}
                  onClick={() => applyPreset('this_year')}
                >
                  {t('presetThisYear')}
                </Button>
                <Button
                  size="s"
                  mode="secondary"
                  stretched
                  disabled={busy}
                  onClick={() => applyPreset('last_year')}
                >
                  {t('presetLastYear')}
                </Button>
                <Button
                  size="s"
                  mode="secondary"
                  stretched
                  disabled={busy}
                  onClick={() => applyPreset('30d')}
                >
                  {t('presetLast30Days')}
                </Button>
              </div>
            ) : (
              <ButtonGroup mode="horizontal" gap="s" stretched={false}>
                <Button size="s" mode="secondary" disabled={busy} onClick={() => applyPreset('all')}>
                  {t('presetAllTime')}
                </Button>
                <Button
                  size="s"
                  mode="secondary"
                  disabled={busy}
                  onClick={() => applyPreset('this_year')}
                >
                  {t('presetThisYear')}
                </Button>
                <Button
                  size="s"
                  mode="secondary"
                  disabled={busy}
                  onClick={() => applyPreset('last_year')}
                >
                  {t('presetLastYear')}
                </Button>
                <Button size="s" mode="secondary" disabled={busy} onClick={() => applyPreset('30d')}>
                  {t('presetLast30Days')}
                </Button>
              </ButtonGroup>
            )}
          </Div>
        </div>
      )}
    </Group>
  );
}
