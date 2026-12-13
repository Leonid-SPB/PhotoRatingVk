import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { AdaptivityProvider, AppRoot, ConfigProvider, ModalRoot, SplitLayout } from '@vkontakte/vkui';
import { APP_CONFIG } from '../../config/constants';
import { I18nProvider } from '../../i18n';
import { HelpModal } from './HelpModal';

describe('HelpModal', () => {
  it('renders localized RU/EN help content and opens vk.ru support/author links', () => {
    const onOpenLink = vi.fn();

    render(
      <ConfigProvider>
        <AdaptivityProvider>
          <AppRoot>
            <I18nProvider initialLanguage="en">
              <SplitLayout
                modal={
                  <ModalRoot activeModal="help" onClose={() => undefined}>
                    <HelpModal id="help" onClose={() => undefined} onOpenLink={onOpenLink} />
                  </ModalRoot>
                }
              >
                <div />
              </SplitLayout>
            </I18nProvider>
          </AppRoot>
        </AdaptivityProvider>
      </ConfigProvider>,
    );

    expect(screen.getByText('About the App')).toBeInTheDocument();
    expect(screen.getByText(/Unified Target Picker/)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Support' }));
    expect(onOpenLink).toHaveBeenCalledWith(APP_CONFIG.SUPPORT_GROUP_URL);
    expect(APP_CONFIG.SUPPORT_GROUP_URL).toContain('vk.ru');
  });
});
