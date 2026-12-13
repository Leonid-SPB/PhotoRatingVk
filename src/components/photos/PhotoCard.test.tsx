import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import type { VkPhoto } from '../../domain/types';
import { I18nProvider } from '../../i18n';
import { PhotoCard } from './PhotoCard';

const SAMPLE_PHOTO: VkPhoto = {
  id: 77,
  album_id: 101,
  owner_id: 1,
  date: 1735689600,
  text: 'Sunset',
  sizes: [{ type: 'p', url: 'https://img/p.jpg', width: 320, height: 220 }],
  likes: { count: 412 },
  comments: { count: 14 },
  reposts: { count: 5 },
};

describe('PhotoCard unambiguous interactions', () => {
  it('opens lightbox on card body click and toggles selection only on checkbox click', () => {
    const onOpenLightbox = vi.fn();
    const onToggleSelect = vi.fn();

    render(
      <I18nProvider initialLanguage="en">
        <PhotoCard
          photo={SAMPLE_PHOTO}
          rank={1}
          pageIndex={0}
          metric="likes"
          albumTitle="Trips"
          selected={false}
          onOpenLightbox={onOpenLightbox}
          onToggleSelect={onToggleSelect}
        />
      </I18nProvider>,
    );

    expect(screen.getByText('#1 · ❤ 412')).toBeInTheDocument();

    fireEvent.click(screen.getByLabelText('Open photo #1'));
    expect(onOpenLightbox).toHaveBeenCalledTimes(1);
    expect(onToggleSelect).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('checkbox', { name: 'Select photo #1' }), { shiftKey: true });
    expect(onToggleSelect).toHaveBeenCalledWith(SAMPLE_PHOTO, 0, true);
    expect(onOpenLightbox).toHaveBeenCalledTimes(1);
  });

  it('cycles thumbnail candidate URLs on error instead of stalling on the same URL', () => {
    const multiSizePhoto: VkPhoto = {
      ...SAMPLE_PHOTO,
      sizes: [
        { type: 'p', url: 'https://img/p.jpg', width: 320, height: 220 },
        { type: 'm', url: 'https://img/m.jpg', width: 130, height: 90 },
      ],
    };

    render(
      <I18nProvider initialLanguage="en">
        <PhotoCard
          photo={multiSizePhoto}
          rank={1}
          pageIndex={0}
          metric="engagement"
          selected={false}
          onOpenLightbox={vi.fn()}
          onToggleSelect={vi.fn()}
        />
      </I18nProvider>,
    );

    const img = screen.getByRole('img');
    expect(img).toHaveAttribute('src', 'https://img/p.jpg');
    fireEvent.error(img);
    expect(screen.getByRole('img')).toHaveAttribute('src', 'https://img/m.jpg');
  });
});
