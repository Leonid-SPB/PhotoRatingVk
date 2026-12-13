import { Button, Footnote } from '@vkontakte/vkui';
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
  onOpenSupport: () => void;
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
  onOpenSupport,
}: AppFooterProps) {
  const { t } = useI18n();

  return (
    <footer className="pr-footer" aria-label="Footer">
      <div className="pr-footer-actions">
        {canFavorite && (
          <Button
            size="s"
            mode="secondary"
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
            mode="secondary"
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
            mode="secondary"
            before={<Icon20ShareOutline />}
            title={t('tooltipShareApp')}
            onClick={onShareApp}
          >
            {t('footerShare')}
          </Button>
        )}
        <Button
          size="s"
          mode="outline"
          before={<Icon20HelpOutline />}
          title={t('tooltipSupport')}
          onClick={onOpenSupport}
        >
          {t('footerSupportCommunity')}
        </Button>
      </div>

      <Footnote className="pr-footer-version">
        v{APP_CONFIG.APP_VERSION}
        {isMock ? ` · ${t('mockModeBadge')}` : ''}
      </Footnote>
    </footer>
  );
}
