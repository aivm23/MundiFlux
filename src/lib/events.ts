import type { Selection } from './view.ts';

const catalog = [{
  id: 'swissFranc2015', from: 'CHF', to: 'EUR',
  sessions: ['2015-01-14', '2015-01-15', '2015-01-16'],
  url: 'https://www.snb.ch/public/asset/en/www-snb-ch/publications/communication/press-releases/2015/pre_20150115/publications0_en/pre_20150115.en.pdf'
}] as const;

export function featuredEvents(days: readonly string[]) {
  return catalog.flatMap(({ id, from, to, sessions, url }) => {
    const [before, announcement, after] = sessions;
    const at = days.indexOf(announcement);
    if (at < 1 || days[at - 1] !== before || days[at + 1] !== after) return [];
    return [{ id, url, window: { from, to, base: at - 1, at, end: at + 1 } satisfies Selection }];
  });
}

export type FeaturedEvent = ReturnType<typeof featuredEvents>[number];

export function activeEvent(events: readonly FeaturedEvent[],
  { from, to, base, end }: Required<Pick<Selection, 'from' | 'to' | 'base' | 'end'>>) {
  return events.find(({ window: w }) =>
    w.from === from && w.to === to && w.base === base && w.end === end);
}
