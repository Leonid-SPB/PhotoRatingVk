import { Banner, Button, ButtonGroup, Group } from '@vkontakte/vkui';
import type { RatingScanCheckpoint } from '../../domain/types';
import { useI18n } from '../../i18n';

interface ResumeCheckpointBannerProps {
  checkpoints: RatingScanCheckpoint[];
  disabled: boolean;
  onResume: (checkpoint: RatingScanCheckpoint) => void;
  onShowPartial: (checkpoint: RatingScanCheckpoint) => void;
  onDiscard: (checkpointId: string) => void;
}

export function ResumeCheckpointBanner({
  checkpoints,
  disabled,
  onResume,
  onShowPartial,
  onDiscard,
}: ResumeCheckpointBannerProps) {
  const { t } = useI18n();
  const latest = checkpoints[0];

  if (!latest) {
    return null;
  }

  return (
    <Group>
      <Banner
        title={t('resumeBannerTitle')}
        subtitle={`${latest.target.title} (${latest.albumTitle}): ${latest.scannedPhotos} / ${latest.totalPhotos}`}
        actions={
          <ButtonGroup mode="horizontal" gap="s">
            <Button size="s" disabled={disabled} onClick={() => onResume(latest)}>
              {t('taskResumeBtn')}
            </Button>
            {latest.collectedPhotos.length > 0 && (
              <Button
                size="s"
                mode="secondary"
                disabled={disabled}
                onClick={() => onShowPartial(latest)}
              >
                {t('resumeShowPartialBtn')}
              </Button>
            )}
            <Button
              size="s"
              mode="tertiary"
              disabled={disabled}
              onClick={() => onDiscard(latest.id)}
            >
              {t('taskDiscardBtn')}
            </Button>
          </ButtonGroup>
        }
      />
    </Group>
  );
}
