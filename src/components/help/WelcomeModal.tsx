import {
  Button,
  Div,
  Group,
  ModalPage,
  ModalPageHeader,
  PanelHeaderButton,
  Text,
  Title,
} from '@vkontakte/vkui';
import { Icon24Cancel, Icon28FavoriteOutline } from '@vkontakte/icons';
import { APP_CONFIG } from '../../config/constants';
import { useI18n } from '../../i18n';

interface WelcomeModalProps {
  id: string;
  canAddToFavorites: boolean;
  favoriteAdded: boolean;
  onAddToFavorites: () => void;
  onClose: () => void;
  onOpenHelp: () => void;
}

export function WelcomeModal({
  id,
  canAddToFavorites,
  favoriteAdded,
  onAddToFavorites,
  onClose,
  onOpenHelp,
}: WelcomeModalProps) {
  const { t } = useI18n();

  return (
    <ModalPage
      id={id}
      className="pr-welcome-modal"
      dynamicContentHeight
      hideCloseButton
      onClose={onClose}
      header={
        <ModalPageHeader
          after={
            <PanelHeaderButton aria-label={t('close')} title={t('close')} onClick={onClose}>
              <Icon24Cancel />
            </PanelHeaderButton>
          }
        >
          <span className="pr-modal-title">{t('welcomeTitle')}</span>
        </ModalPageHeader>
      }
    >
      <Group>
        <Div style={{ textAlign: 'center' }}>
          <img
            src={APP_CONFIG.FALLBACK_THUMB_URL}
            alt={t('appTitle')}
            width={88}
            height={88}
            style={{
              borderRadius: 20,
              marginBottom: 12,
              boxShadow: '0 8px 20px rgba(38, 136, 235, 0.2)',
            }}
          />
          <Title level="2" style={{ marginBottom: 8 }}>
            {t('appTitle')}
          </Title>
          <Text style={{ marginBottom: 14 }}>{t('welcomeDesc')}</Text>

          <ul className="pr-welcome-bullets">
            <li>{t('welcomeBullet1')}</li>
            <li>{t('welcomeBullet2')}</li>
            <li>{t('welcomeBullet3')}</li>
            <li>{t('welcomeBullet4')}</li>
          </ul>

          <div className="pr-inline-actions" style={{ justifyContent: 'center', marginTop: 16 }}>
            <Button size="m" onClick={onClose}>
              {t('welcomeStartBtn')}
            </Button>
            {canAddToFavorites && (
              <Button
                size="m"
                mode="secondary"
                disabled={favoriteAdded}
                before={<Icon28FavoriteOutline width={20} height={20} />}
                onClick={onAddToFavorites}
              >
                {favoriteAdded ? t('footerFavoriteAdded') : t('footerFavorite')}
              </Button>
            )}
            <Button
              size="m"
              mode="outline"
              onClick={() => {
                onClose();
                onOpenHelp();
              }}
            >
              {t('helpButton')}
            </Button>
          </div>
        </Div>
      </Group>
    </ModalPage>
  );
}
