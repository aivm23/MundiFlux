import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { building, dev } from '$app/env';
import { locales } from '../../../params.ts';
import { monthly, readTicSelections, trade } from '../../../lib/tic.ts';

export const entries = () => locales.map(lang => ({ lang }));

export async function load() {
  // Never prerender Treasury data while redistribution rights are unresolved.
  if (dev && !building && existsSync('tic-local')) {
    const [transactions, controls] = await Promise.all([
      readFile('tic-local/slt_table4.txt', 'utf8'),
      readFile('tic-local/slt_table1.txt', 'utf8')
    ]);
    return { sample: false, ...readTicSelections(transactions, controls) };
  }

  // Fictional purchases and sales by instrument. Same definitions as the local series.
  const series = [
    [840, 750, 80, 60, 110, 95, 500, 620],
    [720, 800, 90, 90, 140, 80, 650, 470],
    [810, 720, 60, 90, 120, 60, 520, 450],
    [740, 820, 65, 85, 130, 90, 540, 630],
    [870, 800, 85, 95, 150, 110, 650, 600],
    [900, 780, 70, 60, 170, 140, 700, 550],
    [780, 790, 80, 40, 105, 95, 640, 690],
    [920, 860, 90, 65, 180, 130, 600, 520],
    [940, 820, 75, 65, 140, 120, 620, 670],
    [870, 940, 95, 80, 135, 120, 560, 630],
    [960, 840, 90, 75, 160, 100, 690, 610],
    [880, 820, 65, 90, 160, 130, 680, 560]
  ].map(([treasBuy, treasSell, agencyBuy, agencySell, bondBuy, bondSell, stockBuy, stockSell], i) =>
    monthly(`2025-${String(i + 1).padStart(2, '0')}`, {
      treas: trade(treasBuy, treasSell), agcy: trade(agencyBuy, agencySell),
      corp: trade(bondBuy, bondSell), eqty: trade(stockBuy, stockSell)
    }));
  return { sample: true, series, counterparties: [], unavailableCounterparties: false };
}
