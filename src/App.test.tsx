import { describe, expect, it } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { App } from './App';
import { parseLaunchParams } from './platform/launchParams';
import { createMockVkBridge } from './platform/mockBridge';
import { APP_CONFIG } from './config/constants';

describe('App Phase 1 shell', () => {
  it('initializes mock VK bridge, renders version and clean footer without cross-promo, and toggles language', async () => {
    const launchParams = parseLaunchParams('?mock=1&vk_language=ru', '');
    const bridge = createMockVkBridge(100001);

    render(<App launchParams={launchParams} bridge={bridge} />);

    await waitFor(() => {
      expect(screen.getByText('Готово к построению рейтинга')).toBeInTheDocument();
    });

    expect(screen.getByText(`v${APP_CONFIG.APP_VERSION}`)).toBeInTheDocument();
    expect(screen.queryByText(/Перенос Фото/i)).not.toBeInTheDocument();

    fireEvent.click(screen.getByLabelText('Switch to English'));
    expect(screen.getByText('Photo Rating 3.0')).toBeInTheDocument();
    expect(screen.getByText('Ready to build photo ratings')).toBeInTheDocument();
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
      expect(screen.getByText('Ready to build photo ratings')).toBeInTheDocument();
    });
  });
});
