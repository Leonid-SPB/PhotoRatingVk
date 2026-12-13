import { describe, expect, it } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { App } from './App';
import { parseLaunchParams } from './platform/launchParams';
import { createMockVkBridge } from './platform/mockBridge';
import { APP_CONFIG } from './config/constants';

describe('App Phase 4 workspace flows', () => {
  it('initializes self target, builds rating on click, supports Top-10 select, language toggle, and clean footer', async () => {
    const launchParams = parseLaunchParams('?mock=1&vk_language=ru', '');
    const bridge = createMockVkBridge(100001);

    render(<App launchParams={launchParams} bridge={bridge} />);

    await waitFor(() => {
      expect(screen.getByText('Алексей Смирнов')).toBeInTheDocument();
    });

    expect(screen.getByText(`v${APP_CONFIG.APP_VERSION}`)).toBeInTheDocument();
    expect(screen.queryByText(/Перенос Фото/i)).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Рейтинг!' }));

    await waitFor(
      () => {
        expect(screen.getByText('Топ-10')).toBeInTheDocument();
      },
      { timeout: 5000 },
    );

    fireEvent.click(screen.getByRole('button', { name: 'Топ-10' }));
    expect(screen.getAllByText(/Выбрано:/)[0]).toHaveTextContent('10');

    // Exercise Phase 5 Bottom Action Bar: Wall Post, Story, Copy Link
    fireEvent.click(screen.getByRole('button', { name: /На стену/i }));
    await waitFor(() => {
      expect(bridge.mockState.wallPosts).toHaveLength(1);
    });
    expect(bridge.mockState.wallPosts[0]?.attachments?.split(',')).toHaveLength(10);

    fireEvent.click(screen.getByRole('button', { name: 'В историю' }));
    await waitFor(() => {
      expect(bridge.mockState.stories).toHaveLength(1);
    });

    fireEvent.click(screen.getByTitle('Копировать ссылку'));
    await waitFor(() => {
      expect(bridge.mockState.copiedTexts).toHaveLength(1);
    });
    expect(bridge.mockState.copiedTexts[0]).toContain('https://vk.ru/app54931713#');

    fireEvent.click(screen.getByLabelText('Switch to English'));
    expect(screen.getByText('Photo Rating 3.0')).toBeInTheDocument();
  });

  it('auto-resolves and auto-scans deep-link target from URL hash', async () => {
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
});
