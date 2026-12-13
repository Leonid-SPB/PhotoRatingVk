import { describe, expect, it, vi } from 'vitest';
import { render } from '@testing-library/react';
import { I18nProvider } from '../../i18n';
import type { RatingResultSnapshot } from '../../domain/types';
import { StatsAndToolbar } from './StatsAndToolbar';

function makeSnapshot(overrides: Partial<RatingResultSnapshot> = {}): RatingResultSnapshot {
  return {
    target: { ownerId: 1, entityType: 'user', screenName: 'durov', title: 'Pavel Durov' },
    albumId: 'all',
    albumTitle: 'All albums',
    serviceAlbums: { wall: true, profile: true, saved: false },
    metric: 'engagement',
    topN: 500,
    preScanFilter: { dateFrom: null, dateTo: null },
    wasServerPruned: false,
    isPartial: false,
    totalPhotosInScope: 10518,
    scannedPhotosCount: 10518,
    ratedPhotosCount: 10518,
    photos: [],
    albumTitleMap: {},
    completedAt: Date.now(),
    ...overrides,
  };
}

function renderToolbar(
  snapshot: RatingResultSnapshot,
  opts: { lang?: 'ru' | 'en'; isAndroid?: boolean } = {},
) {
  return render(
    <I18nProvider initialLanguage={opts.lang ?? 'ru'}>
      <StatsAndToolbar
        snapshot={snapshot}
        shownCount={500}
        selectedCount={0}
        displayMetric="engagement"
        reverseOrder={false}
        postScanFilter={{
          minLikes: null,
          minComments: null,
          minReposts: null,
          minEngagement: null,
          dateFrom: null,
          dateTo: null,
          textQuery: '',
          albumId: null,
        }}
        busy={false}
        isAndroid={opts.isAndroid}
        onChangeMinThreshold={vi.fn()}
        onChangeFilter={vi.fn()}
        onResetFilters={vi.fn()}
        onToggleReverse={vi.fn()}
        onOpenFilters={vi.fn()}
        onRescanGlobal={vi.fn()}
        onSelectTop10={vi.fn()}
        onToggleSelectPage={vi.fn()}
        onToggleSelectAll={vi.fn()}
        onClearSelection={vi.fn()}
      />
    </I18nProvider>,
  );
}

describe('StatsAndToolbar', () => {
  it('shows a single scanned number when scan is complete and scanned/total when partial', () => {
    const complete = renderToolbar(makeSnapshot(), { lang: 'ru', isAndroid: false });
    const completePills = complete.container.querySelector('.pr-stats-pills');
    expect(completePills?.textContent).toContain('Просканировано: 10518');
    expect(completePills?.textContent).not.toContain('10518 / 10518');
    complete.unmount();

    const partial = renderToolbar(
      makeSnapshot({ isPartial: true, scannedPhotosCount: 2400, totalPhotosInScope: 10518 }),
      { lang: 'ru', isAndroid: false },
    );
    const partialPills = partial.container.querySelector('.pr-stats-pills');
    expect(partialPills?.textContent).toContain('Просканировано: 2400 / 10518');
  });

  it('uses compact single-row stats pills on Android', () => {
    const { container } = renderToolbar(makeSnapshot(), { lang: 'ru', isAndroid: true });
    const pills = container.querySelector('.pr-stats-pills--android');
    expect(pills).toBeInTheDocument();
    expect(pills?.textContent).toContain('Всего: 10518');
    expect(pills?.textContent).toContain('С рейтингом: 10518');
    expect(pills?.textContent).toContain('Показано: 500');
  });
});
