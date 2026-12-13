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
  isAndroid?: boolean;
  onPause: () => void;
  onResume: () => void;
  onStopWithPartial: () => void;
  onAbort: () => void;
}

export function TaskProgressCard({
  snapshot,
  isAndroid = false,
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
  const fullTitle = `${snapshot.label} — ${statusText}`;

  return (
    <Group>
      <Div className="pr-task-card">
        <div className="pr-task-head">
          <div className="pr-task-info">
            <div className="pr-task-title-row" title={fullTitle}>
              <span className="pr-task-spinner-slot" aria-hidden="true">
                {isRunning ? <Spinner size="s" /> : null}
              </span>
              <Text weight="2" className="pr-task-title-text">
                {fullTitle}
              </Text>
            </div>
            <Footnote className="pr-muted pr-task-meta">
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

          {isActive && (
            <div
              className={`pr-task-actions${isAndroid ? ' pr-task-actions--android' : ''}`}
            >
              <Button
                size="s"
                className="pr-task-pause-btn"
                mode={isPaused ? 'primary' : 'secondary'}
                before={isPaused ? <Icon20PlayCircle /> : <Icon20PauseCircle />}
                title={isPaused ? t('tooltipResumeScan') : t('tooltipPauseScan')}
                onClick={isPaused ? onResume : onPause}
              >
                {isPaused ? t('taskResumeBtn') : t('taskPauseBtn')}
              </Button>
              {snapshot.type === 'rating_scan' && (
                <Button
                  size="s"
                  mode="secondary"
                  disabled={snapshot.processed === 0}
                  before={<Icon20CheckCircleOutline />}
                  title={t('tooltipStopPartial')}
                  onClick={onStopWithPartial}
                >
                  {isAndroid ? t('taskStopPartialShortBtn') : t('taskStopPartialBtn')}
                </Button>
              )}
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
            </div>
          )}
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
