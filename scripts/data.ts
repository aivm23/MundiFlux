import { lstatSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { archiveLimit, source } from '../src/lib/ecb.ts';
import { installHistory } from './install.ts';
import { decodeMarkets, readMarketFiles, writeMarketFiles } from './marketFiles.ts';
import { refreshMarkets } from './markets.ts';

const berlin = new Intl.DateTimeFormat('sv-SE', {
  timeZone: 'Europe/Berlin', year: 'numeric', month: '2-digit', day: '2-digit'
});
const marketDownloadLimit = 8 * 1024 * 1024;

export async function acquireMarkets(now: Date, previous?: Uint8Array): Promise<Buffer> {
  const prior = previous === undefined ? undefined : decodeMarkets(previous);
  const { edition, retained } = await refreshMarkets(url => download(url, marketDownloadLimit), berlin.format(now), prior);
  const bytes = Buffer.from(JSON.stringify(edition));
  decodeMarkets(bytes);
  for (const key of retained) console.warn(`Capital y Liquidez: se conserva el último corte de ${key}.`);
  return bytes;
}

export function downloadHistory() {
  return download(source, archiveLimit);
}

export async function download(url: string, limit: number) {
  const response = await fetch(url, { redirect: 'error', signal: AbortSignal.timeout(30000) });
  if (!response.ok || !response.body) throw new Error(`BCE: HTTP ${response.status}`);
  const chunks = [];
  let size = 0;
  for await (const chunk of response.body) {
    size += chunk.length;
    if (size > limit) throw new Error('El ZIP supera el tamaño previsto.');
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}

if (import.meta.main) {
  const root = fileURLToPath(new URL('..', import.meta.url));
  const dir = new URL('../src/lib/markets', import.meta.url);
  let markets: Buffer | undefined;
  if (lstatSync(dir, { throwIfNoEntry: false })) readMarketFiles(root);
  else markets = await acquireMarkets(new Date());

  const url = new URL('../src/lib/eurofxref-hist.zip', import.meta.url);
  const { id, sessions } = await installHistory(url, await downloadHistory());
  if (markets) writeMarketFiles(root, markets);
  console.log(`BCE: ${sessions.length} sesiones comunes, ${sessions[0].date} → ${sessions.at(-1)!.date}. SHA-256: ${id}`);
}
