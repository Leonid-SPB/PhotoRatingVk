import { Banner, Button, ButtonGroup, Group, Spinner } from '@vkontakte/vkui';
import type { RatingScanCheckpoint } from '../../domain/types';
import { useI18n } from '../../i18n';

interface ResumeCheckpointBannerProps {
  checkpoints: RatingScanCheckpoint[];
  disabled: boolean;
  loadingPartial?: boolean;
  onResume: (checkpoint: RatingScanCheckpoint) => void;
  onShowPartial: (checkpoint: RatingScanCheckpoint) => void;
  onDiscard: (checkpointId: string) => void;
}

export function ResumeCheckpointBanner({
  checkpoints,
  disabled,
  loadingPartial = false,
  onResume,
  onShowPartial,
  onDiscard,
}: ResumeCheckpointBannerProps) {
  const { t } = useI18n();
  const latest = checkpoints[0];

  if (!latest) {
    return null;
  }

  const locked = disabled || loadingPartial;

  return (
    <Group>
      <Banner
        title={t('resumeBannerTitle')}
        subtitle={`${latest.target.title} (${latest.albumTitle}): ${latest.scannedPhotos} / ${latest.totalPhotos}`}
        actions={
          <ButtonGroup mode="horizontal" gap="s">
            <Button size="s" disabled={locked} onClick={() => onResume(latest)}>
              {t('taskResumeBtn')}
            </Button>
            {latest.collectedPhotos.length > 0 && (
              <Button
                size="s"
                mode="secondary"
                disabled={locked}
                before={loadingPartial ? <Spinner size="s" /> : undefined}
                onClick={() => onShowPartial(latest)}
              >
                {t('resumeShowPartialBtn')}
              </Button>
            )}
            <Button
              size="s"
              mode="tertiary"
              disabled={locked}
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
