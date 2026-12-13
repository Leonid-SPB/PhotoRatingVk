import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import { I18nProvider } from '../../i18n';
import { ActionBottomBar } from './ActionBottomBar';

function renderBar(props: Partial<Parameters<typeof ActionBottomBar>[0]> = {}, lang: 'ru' | 'en' = 'en') {
  return render(
    <I18nProvider initialLanguage={lang}>
      <ActionBottomBar
        visible
        filteredCount={25}
        selectedCount={0}
        busy={false}
        storyGenerating={false}
        onShareStory={vi.fn()}
        onExport={vi.fn()}
        onCopyLink={vi.fn()}
        onShareLink={vi.fn()}
        {...props}
      />
    </I18nProvider>,
  );
}

describe('ActionBottomBar', () => {
  it('orders buttons as Story, Share, Link, Export on desktop', () => {
    const { container } = renderBar({ isMobile: false, isAndroid: false }, 'en');
    const buttons = screen.getAllByRole('button').map((btn) => btn.textContent?.trim());
    expect(buttons).toEqual(['Story', 'Share', 'Link', 'Export (25)']);
    expect(container.querySelector('.pr-bottom-bar-inner')).toBeInTheDocument();
    expect(container.querySelector('.pr-bottom-bar-inner--mobile')).not.toBeInTheDocument();
    expect(container.querySelector('.pr-bottom-bar-inner--android')).not.toBeInTheDocument();
  });

  it('uses the 2-row mobile layout independent of language (EN and RU)', () => {
    for (const lang of ['en', 'ru'] as const) {
      const { container, unmount } = renderBar({ isMobile: true, isAndroid: false }, lang);
      expect(container.querySelector('.pr-bottom-bar-inner--mobile')).toBeInTheDocument();
      expect(container.querySelector('.pr-bottom-bar-status')).toBeInTheDocument();
      expect(container.querySelector('.pr-bottom-bar-actions')).toBeInTheDocument();
      expect(container.querySelectorAll('.pr-bottom-bar-row')).toHaveLength(0);
      unmount();
    }
  });

  it('uses fixed 3-row layout on Android: count, Story+Share (centered), Link+Export (centered)', () => {
    for (const lang of ['en', 'ru'] as const) {
      const { container, unmount } = renderBar({ isMobile: true, isAndroid: true }, lang);
      expect(container.querySelector('.pr-bottom-bar-inner--android')).toBeInTheDocument();
      expect(container.querySelector('.pr-bottom-bar-status')).toBeInTheDocument();

      const rows = Array.from(container.querySelectorAll('.pr-bottom-bar-row'));
      expect(rows).toHaveLength(2);

      const row1Buttons = Array.from(rows[0]!.querySelectorAll('button')).map((b) =>
        b.textContent?.trim(),
      );
      const row2Buttons = Array.from(rows[1]!.querySelectorAll('button')).map((b) =>
        b.textContent?.trim(),
      );

      if (lang === 'en') {
        expect(row1Buttons).toEqual(['Story', 'Share']);
        expect(row2Buttons).toEqual(['Link', 'Export (25)']);
      } else {
        expect(row1Buttons).toEqual(['В историю', 'Поделиться']);
        expect(row2Buttons).toEqual(['Ссылка', 'Экспорт (25)']);
      }
      unmount();
    }
  });
});
