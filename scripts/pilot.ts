import { digest, readHistory, type Session } from '../src/lib/ecb.ts';
import { currencies } from '../src/lib/fx.ts';

export type Edition = { id: string; bytes: Uint8Array; sessions: Session[] };

// The pilot supplies the common sessions due at the simulated cutoff, not calendar days.
export async function reconcile(
  active: Edition | undefined,
  expected: readonly string[],
  capture: () => Promise<Uint8Array>
): Promise<Edition> {
  const bytes = await capture();
  const id = await digest(bytes);
  const sessions = await readHistory(bytes, id);
  for (let i = 0; i < Math.max(sessions.length, expected.length); i++) {
    const due = expected[i];
    const observed = sessions[i]?.date;
    if (observed && (!due || observed < due)) throw new Error(`Sesión no prevista: ${observed}.`);
    if (observed !== due) throw new Error(`Falta la sesión prevista: ${due}.`);
  }

  if (active) {
    for (const [i, previous] of active.sessions.entries()) {
      const { date, quotes } = previous;
      if (sessions[i]?.date !== date) throw new Error(`Cambio de histórico: ${date}.`);
      for (const code of currencies) {
        const next = sessions[i].quotes[code];
        if (next !== quotes[code]) {
          throw new Error(`Revisión en cuarentena: ${code}, ${date}, ${quotes[code]} → ${next}.`);
        }
      }
    }
    if (sessions.length === active.sessions.length) return active;
  }
  return { id, bytes, sessions };
}

// The control runs independently of capture, even when the scheduled job is omitted.
export function checkCutoff(active: Edition, expected: readonly string[]) {
  const last = active.sessions.at(-1)!.date;
  const missing = expected.filter(date => date > last);
  return { status: missing.length === 0 ? 'current' : missing.length === 1 ? 'late' : 'incident', missing };
}
