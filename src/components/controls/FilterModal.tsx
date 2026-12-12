import {
  Button,
  ButtonGroup,
  Div,
  FormItem,
  Input,
  ModalPage,
  ModalPageHeader,
  PanelHeaderClose,
  Select,
} from '@vkontakte/vkui';
import type { ResultAlbumFacet } from '../../domain/ranking';
import type { PostScanFilter } from '../../domain/types';
import { useI18n } from '../../i18n';

interface FilterModalProps {
  id: string;
  onClose: () => void;
  filter: PostScanFilter;
  albumFacets: ResultAlbumFacet[];
  showAlbumFacet: boolean;
  onChangeFilter: (patch: Partial<PostScanFilter>) => void;
  onResetFilters: () => void;
}

function parseNonNegIntOrNull(raw: string): number | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;
  const parsed = Number.parseInt(trimmed, 10);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : null;
}

export function FilterModal({
  id,
  onClose,
  filter,
  albumFacets,
  showAlbumFacet,
  onChangeFilter,
  onResetFilters,
}: FilterModalProps) {
  const { t } = useI18n();

  return (
    <ModalPage
      id={id}
      onClose={onClose}
      settlingHeight={100}
      header={
        <ModalPageHeader before={<PanelHeaderClose onClick={onClose} />}>
          {t('filtersModalTitle')}
        </ModalPageHeader>
      }
    >
      <FormItem top={t('filterTextQuery')}>
        <Input
          value={filter.textQuery}
          placeholder={t('filterTextPlaceholder')}
          onChange={(e) => onChangeFilter({ textQuery: e.target.value })}
        />
      </FormItem>

      <div className="pr-date-grid">
        <FormItem top={t('filterMinLikes')}>
          <Input
            type="number"
            min={0}
            value={filter.minLikes === null ? '' : String(filter.minLikes)}
            onChange={(e) => onChangeFilter({ minLikes: parseNonNegIntOrNull(e.target.value) })}
          />
        </FormItem>

        <FormItem top={t('filterMinComments')}>
          <Input
            type="number"
            min={0}
            value={filter.minComments === null ? '' : String(filter.minComments)}
            onChange={(e) =>
              onChangeFilter({ minComments: parseNonNegIntOrNull(e.target.value) })
            }
          />
        </FormItem>

        <FormItem top={t('filterMinReposts')}>
          <Input
            type="number"
            min={0}
            value={filter.minReposts === null ? '' : String(filter.minReposts)}
            onChange={(e) => onChangeFilter({ minReposts: parseNonNegIntOrNull(e.target.value) })}
          />
        </FormItem>
      </div>

      <div className="pr-date-grid">
        <FormItem top={t('dateFromLabel')}>
          <Input
            type="date"
            value={filter.dateFrom ?? ''}
            onChange={(e) => onChangeFilter({ dateFrom: e.target.value || null })}
          />
        </FormItem>

        <FormItem top={t('dateToLabel')}>
          <Input
            type="date"
            value={filter.dateTo ?? ''}
            onChange={(e) => onChangeFilter({ dateTo: e.target.value || null })}
          />
        </FormItem>
      </div>

      {showAlbumFacet && albumFacets.length > 0 && (
        <FormItem top={t('filterAlbumInResults')}>
          <Select
            value={filter.albumId === null ? '' : String(filter.albumId)}
            options={[
              { label: t('filterAllAlbumsOption'), value: '' },
              ...albumFacets.map((f) => ({
                label: `${f.title} (${f.count})`,
                value: String(f.albumId),
              })),
            ]}
            onChange={(e) =>
              onChangeFilter({
                albumId: e.target.value === '' ? null : Number(e.target.value),
              })
            }
          />
        </FormItem>
      )}

      <Div>
        <ButtonGroup mode="horizontal" gap="m" stretched>
          <Button size="l" mode="secondary" stretched onClick={onResetFilters}>
            {t('filterResetBtn')}
          </Button>
          <Button size="l" mode="primary" stretched onClick={onClose}>
            {t('filterApplyBtn')}
          </Button>
        </ButtonGroup>
      </Div>
    </ModalPage>
  );
}
