import { Button, Div, Group, Select } from '@vkontakte/vkui';
import { Icon24ChevronLeft, Icon24ChevronRight } from '@vkontakte/icons';
import { useI18n } from '../../i18n';

interface PaginationBarProps {
  page: number;
  totalPages: number;
  onChangePage: (nextPage: number) => void;
}

export function PaginationBar({ page, totalPages, onChangePage }: PaginationBarProps) {
  const { t } = useI18n();

  if (totalPages <= 1) {
    return null;
  }

  const options = Array.from({ length: totalPages }, (_, idx) => ({
    label: `${idx + 1} ${t('pageOf')} ${totalPages}`,
    value: String(idx + 1),
  }));

  return (
    <Group>
      <Div className="pr-pagination-bar">
        <Button
          size="s"
          mode="secondary"
          disabled={page <= 1}
          before={<Icon24ChevronLeft width={18} height={18} />}
          onClick={() => onChangePage(page - 1)}
        >
          {t('pagePrev')}
        </Button>

        <div style={{ minWidth: 120 }}>
          <Select
            value={String(page)}
            options={options}
            onChange={(e) => onChangePage(Number(e.target.value))}
          />
        </div>

        <Button
          size="s"
          mode="secondary"
          disabled={page >= totalPages}
          after={<Icon24ChevronRight width={18} height={18} />}
          onClick={() => onChangePage(page + 1)}
        >
          {t('pageNext')}
        </Button>
      </Div>
    </Group>
  );
}
