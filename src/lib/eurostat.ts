import { realChange } from './prices.ts';

// Eurostat, ert_bil_eur_m (AVG, SEK) and prc_hicp_minr (TOTAL, I25).
// Sources, capture times and reuse terms: docs/05a-api-evidence.md.
const august = '2026-08';
const september = '2026-09';
const ratesSeen = new Date('2026-12-20T07:48:05.615Z');
const pricesSeen = new Date('2026-12-20T07:48:06.347Z');

export const eurSek = {
  fx: [
    { month: august, level: 11.0232, firstSeenAt: ratesSeen },
    { month: september, level: 11.2329, firstSeenAt: ratesSeen }
  ],
  domesticCpi: [
    { month: august, level: 103.69, firstSeenAt: pricesSeen },
    { month: september, level: 104.32, firstSeenAt: new Date('2026-12-19T23:09:48.437Z') }
  ],
  partnerCpi: [
    { month: august, level: 100.52, firstSeenAt: pricesSeen },
    { month: september, level: 101.47, firstSeenAt: pricesSeen }
  ]
} as const;

export const eurSekChange = realChange(eurSek, august, september, pricesSeen, 'producer');
