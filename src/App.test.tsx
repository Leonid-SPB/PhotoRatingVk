import { beforeEach, describe, expect, it } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { App } from './App';
import { parseLaunchParams } from './platform/launchParams';
import { createMockVkBridge } from './platform/mockBridge';
import { APP_CONFIG } from './config/constants';

describe('App end-to-end flows', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('shows first-run Welcome modal, builds rating, shares Story, copies deep-link, toggles language, and keeps footer free of cross-promo', async () => {
    const launchParams = parseLaunchParams('?mock=1&vk_language=ru', '');
    const bridge = createMockVkBridge(100001);

    render(<App launchParams={launchParams} bridge={bridge} />);

    // First-run Welcome modal opens automatically and closes cleanly
    await waitFor(() => {
      expect(screen.getByText('Добро пожаловать!')).toBeInTheDocument();
    });
    fireEvent.click(screen.getByRole('button', { name: 'Начать' }));

    await waitFor(() => {
      expect(screen.getByText('Алексей Смирнов')).toBeInTheDocument();
    });

    expect(screen.getByText(new RegExp(`^v${APP_CONFIG.APP_VERSION}`))).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Группа поддержки' })).toBeInTheDocument();
    expect(screen.queryByText(/Леонид Азаренков/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Перенос Фото/i)).not.toBeInTheDocument();

    // Build rating
    fireEvent.click(screen.getByRole('button', { name: 'Рейтинг!' }));
    await waitFor(
      () => {
        expect(screen.getByText('Топ-10')).toBeInTheDocument();
      },
      { timeout: 5000 },
    );

    fireEvent.click(screen.getByRole('button', { name: 'Топ-10' }));
    expect(screen.getAllByText(/Выбрано:/)[0]).toHaveTextContent('10');

    // Bottom Action Bar: Story, Copy Link (no Wall Post)
    expect(screen.queryByRole('button', { name: /На стену/i })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'В историю' }));
    await waitFor(() => {
      expect(bridge.mockState.stories).toHaveLength(1);
    });

    fireEvent.click(screen.getByRole('button', { name: 'Ссылка' }));
    await waitFor(() => {
      expect(bridge.mockState.copiedTexts).toHaveLength(1);
    });
    expect(bridge.mockState.copiedTexts[0]).toContain('https://vk.ru/app54931713#');

    // Language toggle + Help modal
    fireEvent.click(screen.getByLabelText('Переключить язык интерфейса (RU / EN)'));
    expect(screen.getByText('Photo Rating 3.0')).toBeInTheDocument();

    fireEvent.click(screen.getByLabelText('Help'));
    await waitFor(() => {
      expect(screen.getByText('About the App')).toBeInTheDocument();
    });
  });

  it('auto-resolves and auto-scans deep-link target from URL hash without blocking with Welcome modal', async () => {
    const launchParams = parseLaunchParams(
      '?mock=1&vk_language=en',
      '#uidGid=tproger&albumId=0&sort=comments',
    );
    const bridge = createMockVkBridge(100001);

    render(<App launchParams={launchParams} bridge={bridge} />);

    await waitFor(
      () => {
        expect(screen.getByText('Типичный программист')).toBeInTheDocument();
        expect(screen.getByText('Top 10')).toBeInTheDocument();
      },
      { timeout: 5000 },
    );
    expect(screen.queryByText('Welcome!')).not.toBeInTheDocument();
  });

  it('shows recoverable error screen when VKWebAppInit fails', async () => {
    const launchParams = parseLaunchParams('?mock=1&vk_language=en', '');
    const baseBridge = createMockVkBridge(100001);
    let attempts = 0;
    const flakyBridge = {
      ...baseBridge,
      async init() {
        attempts += 1;
        if (attempts === 1) {
          throw new Error('Bridge init failed');
        }
      },
    };

    render(<App launchParams={launchParams} bridge={flakyBridge} />);

    await waitFor(() => {
      expect(screen.getByText('Failed to start the app')).toBeInTheDocument();
    });
    expect(screen.getByText('Bridge init failed')).toBeInTheDocument();

    fireEvent.click(screen.getByText('Retry'));
    await waitFor(() => {
      expect(screen.getByText('Алексей Смирнов')).toBeInTheDocument();
    });
  });

  it('uses compact "Select" target button on mobile Android while keeping descriptive label on desktop', async () => {
    const androidParams = parseLaunchParams(
      '?mock=1&vk_language=en&vk_platform=mobile_android',
      '',
    );
    const bridge = createMockVkBridge(100001);
    const { container } = render(<App launchParams={androidParams} bridge={bridge} />);

    await waitFor(() => {
      expect(screen.getByText('Welcome!')).toBeInTheDocument();
    });
    fireEvent.click(screen.getByRole('button', { name: 'Get Started' }));

    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Select' })).toBeInTheDocument();
    });
    expect(screen.queryByRole('button', { name: 'Select User / Community' })).not.toBeInTheDocument();
    expect(container.querySelector('.pr-split-col--mobile')).not.toBeNull();
    expect(screen.getByRole('button', { name: 'Recommend' })).toBeInTheDocument();
  });

  it('applies mobile compact spacing class on mobile_web and omits it on desktop_web', async () => {
    const mobileWebParams = parseLaunchParams('?mock=1&vk_language=en&vk_platform=mobile_web', '');
    const { container: mobileContainer, unmount } = render(
      <App launchParams={mobileWebParams} bridge={createMockVkBridge(100001)} />,
    );
    await waitFor(() => {
      expect(screen.getByText('Welcome!')).toBeInTheDocument();
    });
    expect(mobileContainer.querySelector('.pr-split-col--mobile')).not.toBeNull();
    expect(screen.queryByRole('button', { name: 'Recommend' })).not.toBeInTheDocument();
    unmount();

    const desktopParams = parseLaunchParams('?mock=1&vk_language=en&vk_platform=desktop_web', '');
    const { container: desktopContainer } = render(
      <App launchParams={desktopParams} bridge={createMockVkBridge(100001)} />,
    );
    await waitFor(() => {
      expect(screen.getByText('Welcome!')).toBeInTheDocument();
    });
    expect(desktopContainer.querySelector('.pr-split-col--mobile')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Recommend' })).not.toBeInTheDocument();
  });

  it('shows Top and Return scroll navigation helpers when scrolled down in rated results', async () => {
    const launchParams = parseLaunchParams('?mock=1&vk_language=en', '');
    const bridge = createMockVkBridge(100001);
    render(<App launchParams={launchParams} bridge={bridge} />);

    await waitFor(() => {
      expect(screen.getByText('Welcome!')).toBeInTheDocument();
    });
    fireEvent.click(screen.getByRole('button', { name: 'Get Started' }));

    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Build Rating!' })).toBeInTheDocument();
    });
    fireEvent.click(screen.getByRole('button', { name: 'Build Rating!' }));
    await waitFor(
      () => {
        expect(screen.getByText('Top 10')).toBeInTheDocument();
      },
      { timeout: 5000 },
    );

    // Hidden at scrollY = 0
    expect(
      screen.queryByRole('button', { name: 'Scroll back up to rating controls' }),
    ).not.toBeInTheDocument();

    // Scroll down past top controls
    Object.defineProperty(window, 'scrollY', { value: 420, writable: true, configurable: true });
    fireEvent.scroll(window);

    const topBtn = await screen.findByRole('button', {
      name: 'Scroll back up to rating controls',
    });
    expect(topBtn).toBeInTheDocument();

    let scrolledToTop = false;
    let scrolledBackTarget: number | null = null;
    window.scrollTo = ((opts?: ScrollToOptions | number) => {
      if (typeof opts === 'object') {
        if (opts?.top === 0) scrolledToTop = true;
        else if (typeof opts?.top === 'number') scrolledBackTarget = opts.top;
      } else if (opts === 0) {
        scrolledToTop = true;
      } else if (typeof opts === 'number') {
        scrolledBackTarget = opts;
      }
    }) as typeof window.scrollTo;

    fireEvent.click(topBtn);
    expect(scrolledToTop).toBe(true);

    // Back at top shows Return button
    Object.defineProperty(window, 'scrollY', { value: 0, writable: true, configurable: true });
    fireEvent.scroll(window);

    const returnBtn = await screen.findByRole('button', {
      name: 'Return to previous scroll position',
    });
    expect(returnBtn).toBeInTheDocument();

    fireEvent.click(returnBtn);
    expect(scrolledBackTarget).toBe(420);
  });
});
