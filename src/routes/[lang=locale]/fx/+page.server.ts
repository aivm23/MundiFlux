import { readFile } from 'node:fs/promises';
import { digest, readHistory } from '../../../lib/ecb.ts';
import { exchange, ranking } from '../../../lib/fx.ts';
import { locales } from '../../../params.ts';

export const entries = () => locales.map(lang => ({ lang }));

// This runs at prerender time, not on a public server.
export async function load() {
  const bytes = await readFile('src/lib/eurofxref-hist.zip');
  const id = await digest(bytes);
  const sessions = await readHistory(bytes, id);
  const start = sessions[0];
  const end = sessions.at(-1)!;
  return {
    id,
    start: start.date,
    end: end.date,
    rate: exchange(end.quotes, 'CHF', 'EUR'),
    rows: ranking(start.quotes, end.quotes)
  };
}
