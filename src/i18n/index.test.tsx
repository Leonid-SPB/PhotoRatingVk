import { describe, expect, it } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { detectInitialLanguage } from './detect';
import { I18nProvider, useI18n } from './index';
import { ru } from './ru';
import { en } from './en';

function TestConsumer() {
  const { language, t, toggleLanguage } = useI18n();
  return (
    <div>
      <span data-testid="lang">{language}</span>
      <span data-testid="title">{t('appTitle')}</span>
      <button type="button" onClick={toggleLanguage}>
        toggle
      </button>
    </div>
  );
}

describe('i18n', () => {
  it('detects Russian for ru/uk/be/kz/empty and English otherwise', () => {
    expect(detectInitialLanguage(null)).toBe('ru');
    expect(detectInitialLanguage('ru')).toBe('ru');
    expect(detectInitialLanguage('uk-UA')).toBe('ru');
    expect(detectInitialLanguage('en')).toBe('en');
    expect(detectInitialLanguage('de_DE')).toBe('en');
  });

  it('has identical key sets in RU and EN dictionaries', () => {
    expect(Object.keys(en).sort()).toEqual(Object.keys(ru).sort());
  });

  it('switches language via provider', () => {
    render(
      <I18nProvider initialLanguage="ru">
        <TestConsumer />
      </I18nProvider>,
    );

    expect(screen.getByTestId('lang')).toHaveTextContent('ru');
    expect(screen.getByTestId('title')).toHaveTextContent('Рейтинг фото 3.0');

    fireEvent.click(screen.getByText('toggle'));
    expect(screen.getByTestId('lang')).toHaveTextContent('en');
    expect(screen.getByTestId('title')).toHaveTextContent('Photo Rating 3.0');
  });
});
