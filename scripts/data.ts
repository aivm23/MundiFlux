import { writeFile, rename } from 'node:fs/promises';
import { source, readHistory, digest } from '../src/lib/ecb.ts';

const url = new URL('../src/lib/eurofxref-hist.zip', import.meta.url);
const response = await fetch(source, { redirect: 'error', signal: AbortSignal.timeout(30000) });
if (!response.ok || !response.body) throw new Error(`BCE: HTTP ${response.status}`);
const chunks = [];
let size = 0;
for await (const chunk of response.body) {
  size += chunk.length;
  if (size > 2_000_000) throw new Error('El ZIP supera el tamaño previsto.');
  chunks.push(chunk);
}
const bytes = Buffer.concat(chunks);
const id = await digest(bytes);
const sessions = await readHistory(bytes, id);
const pending = new URL('./pending.zip', url);
await writeFile(pending, bytes);
await rename(pending, url);
console.log(`BCE: ${sessions.length} sesiones comunes, ${sessions[0].date} → ${sessions.at(-1)!.date}. SHA-256: ${id}`);
