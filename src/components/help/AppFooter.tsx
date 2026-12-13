import { Button } from '@vkontakte/vkui';
import {
  Icon20FavoriteOutline,
  Icon20HelpOutline,
  Icon20LikeOutline,
  Icon20ShareOutline,
} from '@vkontakte/icons';
import { APP_CONFIG } from '../../config/constants';
import { useI18n } from '../../i18n';

interface AppFooterProps {
  isMock: boolean;
  canFavorite: boolean;
  canRecommend: boolean;
  canShare: boolean;
  favoriteAdded: boolean;
  onAddToFavorites: () => void;
  onRecommend: () => void;
  onShareApp: () => void;
  onOpenHelp: () => void;
}

export function AppFooter({
  isMock,
  canFavorite,
  canRecommend,
  canShare,
  favoriteAdded,
  onAddToFavorites,
  onRecommend,
  onShareApp,
  onOpenHelp,
}: AppFooterProps) {
  const { t } = useI18n();

  return (
    <footer className="pr-footer" aria-label="Footer">
      <div className="pr-footer-actions">
        {canFavorite && (
          <Button
            size="s"
            mode="tertiary"
            disabled={favoriteAdded}
            before={<Icon20FavoriteOutline />}
            title={t('tooltipFavorite')}
            onClick={onAddToFavorites}
          >
            {favoriteAdded ? t('footerFavoriteAdded') : t('footerFavorite')}
          </Button>
        )}
        {canRecommend && (
          <Button
            size="s"
            mode="tertiary"
            before={<Icon20LikeOutline />}
            title={t('tooltipRecommend')}
            onClick={onRecommend}
          >
            {t('footerRecommend')}
          </Button>
        )}
        {canShare && (
          <Button
            size="s"
            mode="tertiary"
            before={<Icon20ShareOutline />}
            title={t('tooltipShareApp')}
            onClick={onShareApp}
          >
            {t('footerShare')}
          </Button>
        )}
        <Button
          size="s"
          mode="tertiary"
          before={<Icon20HelpOutline />}
          title={t('tooltipHelp')}
          onClick={onOpenHelp}
        >
          {t('helpButton')}
        </Button>
      </div>

      <div className="pr-footer-meta">
        <a href={APP_CONFIG.AUTHOR_URL} target="_blank" rel="noopener noreferrer">
          {t('footerAuthor')}
        </a>
        <span>·</span>
        <a href={APP_CONFIG.SUPPORT_GROUP_URL} target="_blank" rel="noopener noreferrer">
          {t('footerSupport')}
        </a>
        <span>·</span>
        <span className="pr-version-tag">v{APP_CONFIG.APP_VERSION}</span>
        {isMock && (
          <>
            <span>·</span>
            <span>{t('mockModeBadge')}</span>
          </>
        )}
      </div>
    </footer>
  );
}
