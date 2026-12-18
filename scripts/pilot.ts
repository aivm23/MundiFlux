import { identifyHistory } from '../src/lib/ecb.ts';
import { checkContinuity, type Edition } from './install.ts';

export type { Edition };

// The pilot supplies the common sessions due at the simulated cutoff, not calendar days.
export async function reconcile(
  active: Edition | undefined,
  expected: readonly string[],
  capture: () => Promise<Uint8Array>
): Promise<Edition> {
  const candidate = await identifyHistory(await capture());
  const { sessions } = candidate;
  for (let i = 0; i < Math.max(sessions.length, expected.length); i++) {
    const due = expected[i];
    const observed = sessions[i]?.date;
    if (observed && (!due || observed < due)) throw new Error(`Sesión no prevista: ${observed}.`);
    if (observed !== due) throw new Error(`Falta la sesión prevista: ${due}.`);
  }

  return active ? checkContinuity(active, candidate) : candidate;
}

// The control runs independently of capture, even when the scheduled job is omitted.
export function checkCutoff(active: Edition, expected: readonly string[]) {
  const last = active.sessions.at(-1)!.date;
  const missing = expected.filter(date => date > last);
  return { status: missing.length === 0 ? 'current' : missing.length === 1 ? 'late' : 'incident', missing };
}
