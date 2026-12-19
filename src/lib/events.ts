import type { Selection } from './view.ts';

// Most recent first. The middle date is the announcement, not necessarily the vote.
const catalog = [{
  id: 'japan2022', from: 'JPY', to: 'USD',
  sessions: ['2022-12-19', '2022-12-20', '2022-12-21'],
  url: 'https://www.boj.or.jp/en/mopo/mpmdeci/mpr_2022/k221220a.pdf'
}, {
  id: 'brexit2016', from: 'GBP', to: 'EUR',
  sessions: ['2016-06-23', '2016-06-24', '2016-06-27'],
  url: 'https://www.electoralcommission.org.uk/sites/default/files/pdf_file/2016-EU-referendum-report.pdf'
}, {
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
