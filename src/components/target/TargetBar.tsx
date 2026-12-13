import { Avatar, Banner, Button, Group, SimpleCell } from '@vkontakte/vkui';
import { Icon20UsersOutline, Icon28UserOutline } from '@vkontakte/icons';
import type { RatingTarget } from '../../domain/types';
import { useI18n } from '../../i18n';

interface TargetBarProps {
  target: RatingTarget | null;
  disabled: boolean;
  isMobile?: boolean;
  onOpenPicker: () => void;
}

export function TargetBar({ target, disabled, isMobile = false, onOpenPicker }: TargetBarProps) {
  const { t } = useI18n();

  const typeBadge = target
    ? target.entityType === 'user'
      ? target.isSelf
        ? t('targetSelf')
        : t('targetTypeUser')
      : target.communitySubtype === 'page'
        ? t('targetTypePage')
        : target.communitySubtype === 'event'
          ? t('targetTypeEvent')
          : t('targetTypeGroup')
    : '';

  const isPrivateRestricted = Boolean(target?.isClosed && !target?.canAccessClosed);

  return (
    <Group>
      <SimpleCell
        className="pr-target-cell"
        disabled={disabled}
        onClick={disabled ? undefined : onOpenPicker}
        before={
          <Avatar
            size={44}
            src={target?.avatarUrl}
            fallbackIcon={
              target?.entityType === 'community' ? (
                <Icon20UsersOutline width={24} height={24} />
              ) : (
                <Icon28UserOutline />
              )
            }
          />
        }
        subtitle={
          target
            ? `${typeBadge} · @${target.screenName}${isPrivateRestricted ? ` · ${t('targetClosedBadge')}` : ''}`
            : t('targetLabel')
        }
        after={
          <Button
            size="s"
            mode="secondary"
            disabled={disabled}
            title={t('tooltipSelectTarget')}
            onClick={(e) => {
              e.stopPropagation();
              onOpenPicker();
            }}
          >
            {isMobile ? t('targetChangeMobile') : t('targetChange')}
          </Button>
        }
      >
        {target ? target.title : t('targetSelectTitle')}
      </SimpleCell>

      {isPrivateRestricted && (
        <Banner title={t('targetClosedBadge')} subtitle={t('targetClosedNotice')} />
      )}
    </Group>
  );
}
