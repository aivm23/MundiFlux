import { units } from '../src/lib/fx.ts';
import { downloadHistory } from './data.ts';
import { checkContinuity, type Edition } from './install.ts';
import { reconcile } from './pilot.ts';

// Only entries marked as TARGET closing days on the ECB calendar, not office holidays.
const closed = new Set([
  '2026-01-01', '2026-04-03', '2026-04-06', '2026-05-01', '2026-12-25', '2026-12-26',
  '2027-01-01', '2027-03-26', '2027-03-29', '2027-05-01', '2027-12-25', '2027-12-26'
]);
const berlin = new Intl.DateTimeFormat('sv-SE', {
  timeZone: 'Europe/Berlin', year: 'numeric', month: '2-digit', day: '2-digit',
  hour: '2-digit', minute: '2-digit', hourCycle: 'h23'
});

export async function nextEdition(active: Edition, now: Date) {
  const [today, time] = berlin.format(now).split(' ');
  const expected = active.sessions.map(s => s.date);
  const date = new Date(expected.at(-1)!);
  for (;;) {
    date.setUTCDate(date.getUTCDate() + 1);
    const day = date.toISOString().slice(0, 10);
    if (day > today || (day === today && time < '17:30')) break;
    const year = date.getUTCFullYear();
    if (year < 2026 || year > 2027) throw Error(`Revisar el calendario TARGET para ${year}.`);
    if (date.getUTCDay() % 6 !== 0 && !closed.has(day)) expected.push(day);
  }
  if (expected.length === active.sessions.length) return;
  const candidate = await reconcile(undefined, expected, downloadHistory);
  return checkContinuity(active, candidate, units);
}
