import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AdaptivityProvider,
  AppRoot,
  Button,
  ConfigProvider,
  Div,
  Group,
  Panel,
  PanelHeader,
  PanelHeaderButton,
  Placeholder,
  Spinner,
  SplitCol,
  SplitLayout,
  Subhead,
  View,
} from '@vkontakte/vkui';
import { Icon28ErrorCircleOutline, Icon56LikeOutline } from '@vkontakte/icons';
import { APP_CONFIG } from './config/constants';
import { detectInitialLanguage } from './i18n/detect';
import { I18nProvider, useI18n } from './i18n';
import { parseLaunchParams, type LaunchParams } from './platform/launchParams';
import {
  computeDesktopIframeSize,
  createVkBridgeAdapter,
  type AppearanceType,
  type VkBridgeAdapter,
} from './platform/vkBridge';

export interface AppProps {
  launchParams?: LaunchParams;
  bridge?: VkBridgeAdapter;
}

type InitState =
  | { status: 'loading' }
  | { status: 'ready' }
  | { status: 'error'; message: string };

interface AppShellProps {
  bridge: VkBridgeAdapter;
  launchParams: LaunchParams;
  initState: InitState;
  onRetryInit: () => void;
}

function AppShell({ bridge, launchParams, initState, onRetryInit }: AppShellProps) {
  const { t, toggleLanguage } = useI18n();

  return (
    <SplitLayout>
      <SplitCol autoSpaced>
        <View activePanel="main">
          <Panel id="main">
            <PanelHeader
              after={
                <div className="pr-header-actions">
                  <PanelHeaderButton
                    aria-label={t('languageToggleTitle')}
                    title={t('languageToggleTitle')}
                    onClick={toggleLanguage}
                  >
                    <Subhead weight="2">{t('languageToggle')}</Subhead>
                  </PanelHeaderButton>
                </div>
              }
            >
              {t('appTitle')}
            </PanelHeader>

            <div className="pr-main-col">
              {initState.status === 'loading' && (
                <Group>
                  <Placeholder icon={<Spinner size="l" />} title={t('loadingInit')} />
                </Group>
              )}

              {initState.status === 'error' && (
                <Group>
                  <Placeholder
                    icon={<Icon28ErrorCircleOutline width={56} height={56} />}
                    title={t('initErrorTitle')}
                    action={
                      <Button size="m" onClick={onRetryInit}>
                        {t('retryButton')}
                      </Button>
                    }
                  >
                    {initState.message || t('initErrorDefault')}
                  </Placeholder>
                </Group>
              )}

              {initState.status === 'ready' && (
                <Group>
                  <Placeholder
                    icon={<Icon56LikeOutline />}
                    title={t('readyPlaceholderTitle')}
                  >
                    {t('readyPlaceholderText')}
                    {bridge.isMock && (
                      <Div>
                        <strong>{t('mockModeBadge')}</strong>
                        {launchParams.deepLink.uidGid
                          ? ` · #${launchParams.deepLink.uidGid}`
                          : ''}
                      </Div>
                    )}
                  </Placeholder>
                </Group>
              )}

              <footer className="pr-footer" aria-label="Footer">
                <a href={APP_CONFIG.AUTHOR_URL} target="_blank" rel="noopener noreferrer">
                  {t('footerAuthor')}
                </a>
                <span>·</span>
                <a href={APP_CONFIG.SUPPORT_GROUP_URL} target="_blank" rel="noopener noreferrer">
                  {t('footerSupport')}
                </a>
                <span>·</span>
                <span className="pr-version-tag">v{APP_CONFIG.APP_VERSION}</span>
              </footer>
            </div>
          </Panel>
        </View>
      </SplitCol>
    </SplitLayout>
  );
}

export function App({ launchParams: injectedParams, bridge: injectedBridge }: AppProps) {
  const launchParams = useMemo(
    () => injectedParams ?? parseLaunchParams(),
    [injectedParams],
  );
  const bridge = useMemo(
    () => injectedBridge ?? createVkBridgeAdapter(launchParams),
    [injectedBridge, launchParams],
  );

  const [appearance, setAppearance] = useState<AppearanceType>('light');
  const [initState, setInitState] = useState<InitState>({ status: 'loading' });
  const [initAttempt, setInitAttempt] = useState(0);

  const initialLanguage = useMemo(
    () => detectInitialLanguage(launchParams.vkLanguage),
    [launchParams.vkLanguage],
  );

  const handleRetry = useCallback(() => {
    setInitState({ status: 'loading' });
    setInitAttempt((prev) => prev + 1);
  }, []);

  useEffect(() => {
    let cancelled = false;
    const unsubscribe = bridge.subscribeConfig((cfg) => {
      if (cancelled) return;
      if (cfg.appearance) {
        setAppearance(cfg.appearance);
      }
      if (launchParams.vkPlatform === 'desktop_web') {
        const size = computeDesktopIframeSize({
          viewportWidth: cfg.viewportWidth,
          viewportHeight: cfg.viewportHeight,
          screenAvailWidth: cfg.availWidth ?? window.screen?.availWidth,
          screenAvailHeight: cfg.availHeight ?? window.screen?.availHeight,
        });
        void bridge.resizeWindow(size.width, size.height);
      }
    });

    const runInit = async () => {
      try {
        await bridge.init();
        const cfg = await bridge.getConfig();
        if (cancelled) return;
        if (cfg?.appearance) {
          setAppearance(cfg.appearance);
        }
        if (launchParams.vkPlatform === 'desktop_web') {
          const size = computeDesktopIframeSize({
            viewportWidth: cfg?.viewportWidth,
            viewportHeight: cfg?.viewportHeight,
            screenAvailWidth: cfg?.availWidth ?? window.screen?.availWidth,
            screenAvailHeight: cfg?.availHeight ?? window.screen?.availHeight,
          });
          void bridge.resizeWindow(size.width, size.height);
        }
        setInitState({ status: 'ready' });
      } catch (err) {
        if (cancelled) return;
        const message = err instanceof Error ? err.message : String(err);
        setInitState({ status: 'error', message });
      }
    };

    void runInit();

    return () => {
      cancelled = true;
      unsubscribe();
    };
  }, [bridge, launchParams.vkPlatform, initAttempt]);

  return (
    <ConfigProvider colorScheme={appearance}>
      <AdaptivityProvider>
        <AppRoot>
          <I18nProvider initialLanguage={initialLanguage}>
            <AppShell
              bridge={bridge}
              launchParams={launchParams}
              initState={initState}
              onRetryInit={handleRetry}
            />
          </I18nProvider>
        </AppRoot>
      </AdaptivityProvider>
    </ConfigProvider>
  );
}
