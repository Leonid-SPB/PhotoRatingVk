import type { RefObject } from 'react';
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
  isMobile?: boolean;
  isAndroid?: boolean;
  barRef?: RefObject<HTMLDivElement | null>;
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
  isMobile = false,
  isAndroid = false,
  barRef,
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

  const storyButton = (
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
  );

  const shareButton = (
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
  );

  const linkButton = (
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
  );

  const exportButton = (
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
  );

  const innerClassName = isAndroid
    ? 'pr-bottom-bar-inner pr-bottom-bar-inner--android'
    : isMobile
      ? 'pr-bottom-bar-inner pr-bottom-bar-inner--mobile'
      : 'pr-bottom-bar-inner';

  return (
    <FixedLayout vertical="bottom" filled className="pr-bottom-bar">
      <div ref={barRef}>
        <Separator />
        <div className={innerClassName}>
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

          {isAndroid ? (
            <>
              <div className="pr-bottom-bar-row">
                {storyButton}
                {shareButton}
              </div>
              <div className="pr-bottom-bar-row">
                {linkButton}
                {exportButton}
              </div>
            </>
          ) : (
            <div className="pr-bottom-bar-actions">
              {storyButton}
              {shareButton}
              {linkButton}
              {exportButton}
            </div>
          )}
        </div>
      </div>
    </FixedLayout>
  );
}
