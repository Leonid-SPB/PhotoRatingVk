import { Button, FixedLayout, Footnote, Separator, Spinner } from '@vkontakte/vkui';
import {
  Icon20CopyOutline,
  Icon20DownloadOutline,
  Icon20ShareOutline,
  Icon20StoryOutline,
} from '@vkontakte/icons';
import { useI18n } from '../../i18n';

interface ActionBottomBarProps {
  visible: boolean;
  filteredCount: number;
  selectedCount: number;
  busy: boolean;
  storyGenerating: boolean;
  onShareStory: () => void;
  onExport: () => void;
  onCopyLink: () => void;
  onShareLink: () => void;
}

export function ActionBottomBar({
  visible,
  filteredCount,
  selectedCount,
  busy,
  storyGenerating,
  onShareStory,
  onExport,
  onCopyLink,
  onShareLink,
}: ActionBottomBarProps) {
  const { t } = useI18n();

  if (!visible || filteredCount === 0) {
    return null;
  }

  const exportCount = selectedCount > 0 ? selectedCount : filteredCount;

  return (
    <FixedLayout vertical="bottom" filled className="pr-bottom-bar">
      <Separator />
      <div className="pr-bottom-bar-inner">
        <div className="pr-bottom-bar-status">
          <Footnote className="pr-muted">
            {selectedCount > 0 ? (
              <>
                {t('selectedCountLabel')}: <strong>{selectedCount}</strong>
              </>
            ) : (
              <>
                {t('bottomBarReadyHint')}: <strong>{filteredCount}</strong>
              </>
            )}
          </Footnote>
        </div>

        <div className="pr-bottom-bar-actions">
          <Button
            size="s"
            mode="primary"
            disabled={busy || storyGenerating}
            before={storyGenerating ? <Spinner size="s" /> : <Icon20StoryOutline />}
            title={t('tooltipShareStory')}
            onClick={onShareStory}
          >
            {t('shareStory')}
          </Button>

          <Button
            size="s"
            mode="secondary"
            disabled={busy}
            before={<Icon20DownloadOutline />}
            title={t('tooltipExportPhotos')}
            onClick={onExport}
          >
            {t('exportPhotos')} ({exportCount})
          </Button>

          <Button
            size="s"
            mode="tertiary"
            disabled={busy}
            before={<Icon20CopyOutline />}
            onClick={onCopyLink}
            title={t('tooltipCopyLink')}
          >
            {t('copyLinkShort')}
          </Button>

          <Button
            size="s"
            mode="tertiary"
            disabled={busy}
            before={<Icon20ShareOutline />}
            onClick={onShareLink}
            title={t('tooltipShareLink')}
          >
            {t('footerShare')}
          </Button>
        </div>
      </div>
    </FixedLayout>
  );
}
