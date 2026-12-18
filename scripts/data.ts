import { archiveLimit, source } from '../src/lib/ecb.ts';
import { installHistory } from './install.ts';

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
  const url = new URL('../src/lib/eurofxref-hist.zip', import.meta.url);
  const { id, sessions } = await installHistory(url, await downloadHistory());
  console.log(`BCE: ${sessions.length} sesiones comunes, ${sessions[0].date} → ${sessions.at(-1)!.date}. SHA-256: ${id}`);
}
