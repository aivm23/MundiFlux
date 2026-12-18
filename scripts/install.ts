import { open, readFile, rename, unlink } from 'node:fs/promises';
import { identifyHistory } from '../src/lib/ecb.ts';
import { currencies, units } from '../src/lib/fx.ts';

export type Edition = Awaited<ReturnType<typeof identifyHistory>>;

export function checkContinuity(
  active: Edition, candidate: Edition,
  value: (quote: string) => string | bigint = quote => quote
) {
  const { sessions } = candidate;
  for (const [i, { date, quotes }] of active.sessions.entries()) {
    if (sessions[i]?.date !== date) throw new Error(`Cambio de histórico: ${date}.`);
    for (const code of currencies) {
      const next = sessions[i].quotes[code];
      if (next !== quotes[code] && value(next) !== value(quotes[code])) {
        throw new Error(`Revisión en cuarentena: ${code}, ${date}, ${quotes[code]} → ${next}.`);
      }
    }
  }
  return sessions.length === active.sessions.length ? active : candidate;
}

async function installed(target: URL) {
  let bytes: Uint8Array;
  try {
    bytes = await readFile(target);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code === 'ENOENT') return;
    throw error;
  }
  return identifyHistory(bytes);
}

export async function installHistory(target: URL, bytes: Uint8Array) {
  const candidate = await identifyHistory(bytes);
  const pending = new URL('./pending.zip', target);
  // The exclusive file is both staging area and lock. Never remove another writer's file.
  const file = await open(pending, 'wx');
  let moved = false;
  let failure: unknown;
  try {
    try {
      const active = await installed(target);
      if (active) {
        const last = active.sessions.at(-1)!.date;
        const cutoff = candidate.sessions.at(-1)!.date;
        if (cutoff < last) throw new Error(`El corte retrocede: ${last} → ${cutoff}.`);
        if (checkContinuity(active, candidate, units) === active) return active;
      }
      await file.writeFile(candidate.bytes);
    } finally {
      await file.close();
    }
    await rename(pending, target);
    moved = true;
    return candidate;
  } catch (error) {
    failure = error;
    throw error;
  } finally {
    if (!moved) {
      try {
        await unlink(pending);
      } catch (cleanup) {
        if (failure instanceof Error) throw new AggregateError([failure, cleanup], failure.message);
        throw cleanup;
      }
    }
  }
}
