// August → September 2026, fixed alongside the Eurostat example. Store the unrounded
// factors, not a second history: the dialog also works without either data download.
// Reproduction and source editions: docs/05a-api-evidence.md#contraste-mensual-del-euro
export const euroBaskets = {
  mf11: { cutoff: '2026-12-17', factor: 0.9982478557686281 },
  bis: {
    source: 'https://data.bis.org/topics/EER',
    capturedAt: '2026-12-19T22:47:57.466Z',
    nominal: 0.9974401170232218,
    real: 0.999322362052275
  }
} as const;
