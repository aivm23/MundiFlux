import { zipSync } from 'fflate';
import { digest, source, type Session } from '../src/lib/ecb.ts';
import { dueDates, observations, updateEntries } from '../src/lib/updates.ts';
import { currencies, units } from '../src/lib/fx.ts';
import { download } from './data.ts';

const recent = () => download(new URL('eurofxref-hist-90d.xml', source).href, 131072);

// The daily ZIP cannot attest to the previous close. Reconcile it before publishing.
export async function confirmClose(previous: Session, current: Session) {
  const [check] = observations(await recent(), previous, [current.date], true);
  for (const code of currencies) {
    if (units(check.quotes[code]) !== units(current.quotes[code])) {
      throw Error(`Fuentes del BCE en desacuerdo: ${code}, ${current.date}.`);
    }
  }
}

const berlin = new Intl.DateTimeFormat('sv-SE', {
  timeZone: 'Europe/Berlin', year: 'numeric', month: '2-digit', day: '2-digit',
  hour: '2-digit', minute: '2-digit', hourCycle: 'h23'
});

export async function nextEdition(last: Session, now: Date, earlier?: Uint8Array) {
  const [today, time] = berlin.format(now).split(' ');
  const expected = dueDates(last.date, today);
  if (time < '17:30' && expected.at(-1) === today) expected.pop();
  const cutoff = expected.at(-1);
  if (!cutoff) return;

  const xml = expected.length > 1;
  const original = xml ? await recent() : await download(new URL('eurofxref.zip', source).href, 8192);
  const sessions = observations(original, last, expected, xml);
  const name = `${cutoff}-${await digest(original)}.${xml ? 'xml' : 'zip'}`;
  const entries = earlier ? updateEntries(earlier) : {};
  const bytes = zipSync({ ...entries, [name]: original }, { mtime: new Date(2000, 0, 1) });
  return { bytes, sessions };
}
