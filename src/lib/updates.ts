import { unzipSync } from 'fflate';
import { archiveLimit, digest, type Session } from './ecb.ts';
import { currencies, units } from './fx.ts';
import { readDaily, readRecent } from './observations.ts';
import { isTargetSession } from './target.ts';

export function dueDates(after: string, through: string) {
  const days: string[] = [];
  const date = new Date(after);
  for (;;) {
    date.setUTCDate(date.getUTCDate() + 1);
    const day = date.toISOString().slice(0, 10);
    if (day > through) return days;
    const year = date.getUTCFullYear();
    const session = isTargetSession(date);
    if (year < 2026 || year > 2027 || session === undefined) {
      throw Error(`Revisar el calendario TARGET para ${year}.`);
    }
    if (session) days.push(day);
  }
}

export function editionId(base: string, updates?: string) {
  return updates ? digest(new TextEncoder().encode(base + '\n' + updates)) : base;
}

export function updateEntries(bytes: Uint8Array) {
  const seen = new Set<string>();
  let total = 0;
  if (bytes.length > archiveLimit) throw Error('Paquete de novedades demasiado grande.');
  const entries = unzipSync(bytes, { filter: file => {
    total += file.originalSize;
    if (!/^\d{4}-\d{2}-\d{2}-[a-f0-9]{64}\.(zip|xml)$/.test(file.name) ||
        seen.has(file.name) || file.originalSize > 131072 || total > archiveLimit * 4) {
      throw Error('Paquete de novedades no válido.');
    }
    seen.add(file.name);
    return true;
  } });
  if (!seen.size) throw Error('Paquete de novedades vacío.');
  return entries;
}

// A catch-up feed overlaps the confirmed close. Only new sessions extend the series.
export function observations(bytes: Uint8Array, previous: Session, expected: string[], xml: boolean) {
  const rows = xml ? readRecent(bytes) : [readDaily(bytes)];
  if (xml) {
    const overlap = rows.find(s => s.date === previous.date);
    if (!overlap) throw Error(`No hay solapamiento con la sesión ${previous.date}.`);
    for (const code of currencies) {
      const a = previous.quotes[code], b = overlap.quotes[code];
      if (units(a) !== units(b)) throw Error(`Revisión en cuarentena: ${code}, ${previous.date}, ${a} → ${b}.`);
    }
  }
  const added = rows.filter(s => s.date > previous.date);
  for (let i = 0; i < Math.max(expected.length, added.length); i++) {
    const actual = added[i]?.date;
    if (actual && (!expected[i] || actual < expected[i])) throw Error(`Sesión no prevista: ${actual}.`);
    if (actual !== expected[i]) throw Error(`Falta la sesión prevista: ${expected[i]}.`);
  }
  return added;
}

export async function readUpdates(bytes: Uint8Array, previous: Session) {
  const additions: Session[] = [];
  const entries = updateEntries(bytes);
  for (const name of Object.keys(entries).sort()) {
    const through = name.slice(0, 10);
    const file = entries[name];
    if (await digest(file) !== name.slice(11, 75)) throw Error('No coincide la huella de las novedades.');
    const added = observations(file, previous, dueDates(previous.date, through), name.endsWith('.xml'));
    if (added.at(-1)?.date !== through) throw Error('Corte de novedades no válido.');
    additions.push(...added);
    previous = added.at(-1)!;
  }
  return additions;
}
