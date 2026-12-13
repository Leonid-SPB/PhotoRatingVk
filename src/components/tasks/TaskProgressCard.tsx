import { Button, Div, Footnote, Group, Progress, Spinner, Text } from '@vkontakte/vkui';
import {
  Icon20CancelCircleOutline,
  Icon20CheckCircleOutline,
  Icon20PauseCircle,
  Icon20PlayCircle,
} from '@vkontakte/icons';
import { useI18n } from '../../i18n';
import type { TaskSnapshot } from '../../tasks/taskEngine';

interface TaskProgressCardProps {
  snapshot: TaskSnapshot;
  onPause: () => void;
  onResume: () => void;
  onStopWithPartial: () => void;
  onAbort: () => void;
}

export function TaskProgressCard({
  snapshot,
  onPause,
  onResume,
  onStopWithPartial,
  onAbort,
}: TaskProgressCardProps) {
  const { t, language } = useI18n();

  const isRunning = snapshot.status === 'running';
  const isPaused = snapshot.status === 'paused';
  const isActive = isRunning || isPaused;

  if (!isActive && snapshot.status !== 'failed') {
    return null;
  }

  const formatEta = (seconds: number): string => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    if (language === 'ru') {
      return mins > 0 ? `~${mins} мин ${secs} с` : `~${secs} с`;
    }
    return mins > 0 ? `~${mins}m ${secs}s` : `~${secs}s`;
  };

  const statusText =
    snapshot.status === 'running'
      ? t('taskStatusRunning')
      : snapshot.status === 'paused'
        ? snapshot.pauseReason === 'offline'
          ? t('taskStatusPausedOffline')
          : snapshot.pauseReason === 'auth'
            ? t('taskStatusPausedAuth')
            : snapshot.pauseReason === 'captcha'
              ? t('taskStatusPausedCaptcha')
              : snapshot.pauseReason === 'background'
                ? t('taskStatusPausedBackground')
                : t('taskStatusPaused')
        : t('taskStatusFailed');

  const isIndeterminate = isRunning && snapshot.total === 0;

  return (
    <Group>
      <Div className="pr-task-card">
        <div className="pr-task-head">
          <div>
            <div className="pr-task-title-row">
              {isRunning && <Spinner size="s" />}
              <Text weight="2">
                {snapshot.label} — {statusText}
              </Text>
            </div>
            <Footnote className="pr-muted">
              {isIndeterminate ? (
                t('taskPreparingProgress')
              ) : (
                <>
                  {snapshot.processed} / {snapshot.total} ({snapshot.percent}%)
                  {snapshot.ratedCount > 0
                    ? ` · ${t('taskRatedFoundLabel')}: ${snapshot.ratedCount}`
                    : ''}
                  {isRunning && snapshot.etaSeconds !== null
                    ? ` · ${t('taskEtaLabel')}: ${formatEta(snapshot.etaSeconds)}`
                    : ''}
                </>
              )}
            </Footnote>
          </div>

          <div className="pr-inline-actions">
            {isRunning && (
              <Button
                size="s"
                mode="secondary"
                before={<Icon20PauseCircle />}
                title={t('tooltipPauseScan')}
                onClick={onPause}
              >
                {t('taskPauseBtn')}
              </Button>
            )}
            {isPaused && (
              <Button
                size="s"
                mode="primary"
                before={<Icon20PlayCircle />}
                title={t('tooltipResumeScan')}
                onClick={onResume}
              >
                {t('taskResumeBtn')}
              </Button>
            )}
            {isActive && snapshot.type === 'rating_scan' && snapshot.processed > 0 && (
              <Button
                size="s"
                mode="secondary"
                before={<Icon20CheckCircleOutline />}
                title={t('tooltipStopPartial')}
                onClick={onStopWithPartial}
              >
                {t('taskStopPartialBtn')}
              </Button>
            )}
            {isActive && (
              <Button
                size="s"
                appearance="negative"
                mode="secondary"
                before={<Icon20CancelCircleOutline />}
                title={t('tooltipDiscardScan')}
                onClick={onAbort}
              >
                {t('taskDiscardBtn')}
              </Button>
            )}
          </div>
        </div>

        <div style={{ marginTop: 10 }}>
          {isIndeterminate ? (
            <div className="pr-indeterminate-bar" role="progressbar" aria-label={snapshot.label} />
          ) : (
            <Progress value={snapshot.percent} />
          )}
        </div>

        {snapshot.status === 'failed' && snapshot.errorMessage && (
          <Footnote className="pr-error-text" style={{ marginTop: 8 }}>
            {snapshot.errorMessage}
          </Footnote>
        )}
      </Div>
    </Group>
  );
}
