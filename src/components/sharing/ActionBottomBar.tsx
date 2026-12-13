import { Button, FixedLayout, Footnote, Separator, Spinner } from '@vkontakte/vkui';
import {
  Icon20CopyOutline,
  Icon20DownloadOutline,
  Icon20ShareOutline,
  Icon20StoryOutline,
  Icon20WriteOutline,
} from '@vkontakte/icons';
import { APP_CONFIG } from '../../config/constants';
import { useI18n } from '../../i18n';

interface ActionBottomBarProps {
  visible: boolean;
  filteredCount: number;
  selectedCount: number;
  busy: boolean;
  storyGenerating: boolean;
  onPostToWall: () => void;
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
  onPostToWall,
  onShareStory,
  onExport,
  onCopyLink,
  onShareLink,
}: ActionBottomBarProps) {
  const { t } = useI18n();

  if (!visible || filteredCount === 0) {
    return null;
  }

  const wallAttachCount =
    selectedCount > 0
      ? Math.min(selectedCount, APP_CONFIG.WALL_POST_MAX_PHOTOS)
      : Math.min(filteredCount, APP_CONFIG.WALL_POST_MAX_PHOTOS);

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
                {selectedCount > APP_CONFIG.WALL_POST_MAX_PHOTOS
                  ? ` (${t('wallPostMaxHint')})`
                  : ''}
              </>
            ) : (
              <>
                {t('bottomBarDefaultHint')} ({wallAttachCount})
              </>
            )}
          </Footnote>
        </div>

        <div className="pr-bottom-bar-actions">
          <Button
            size="s"
            mode="primary"
            disabled={busy}
            before={<Icon20WriteOutline />}
            title={t('tooltipPostToWall')}
            onClick={onPostToWall}
          >
            {t('postToWall')} ({wallAttachCount})
          </Button>

          <Button
            size="s"
            mode="secondary"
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
