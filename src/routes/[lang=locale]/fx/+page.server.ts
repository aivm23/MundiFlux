import { readdir, readFile } from 'node:fs/promises';
import { archiveLimit, digest, identifyHistory, type Session } from '../../../lib/ecb.ts';
import { exchange, ranking } from '../../../lib/fx.ts';
import { editionId, readUpdates } from '../../../lib/updates.ts';
import { locales } from '../../../params.ts';

export const entries = () => locales.map(lang => ({ lang }));

async function optionalFile(path: string) {
  try {
    return await readFile(path);
  } catch (error) {
    if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
  }
}

// This runs at prerender time, not on a public server.
export async function load() {
  const names = (await readdir('static')).filter(name => /^updates(?:-.*)?\.zip$/.test(name));
  if (names.length > 1) throw new Error('Expected a single updates archive.');
  const [bytes, snapshot, pack] = await Promise.all([
    readFile('src/lib/eurofxref-hist.zip'),
    optionalFile('.mundiflux-base.json'),
    names.length ? readFile('static/' + names[0]) : undefined
  ]);
  let base: { id: string; first: Session; last: Session };
  if (snapshot) {
    if (!pack) throw new Error('Expected updates.zip for the daily build.');
    // The isolated daily build supplies endpoints from the verified original base.
    base = JSON.parse(snapshot.toString('utf8'));
    if (bytes.length > archiveLimit || await digest(bytes) !== base.id) {
      throw new Error('The historical base does not match its SHA-256.');
    }
  } else {
    const { id, sessions } = await identifyHistory(bytes);
    base = { id, first: sessions[0], last: sessions.at(-1)! };
  }

  const additions = pack ? await readUpdates(pack, base.last) : [];
  const updates = pack ? { id: await digest(pack), start: additions[0].date } : null;
  if (updates && names[0] !== 'updates-' + updates.id + '.zip') throw new Error('Invalid updates archive name.');
  const end = additions.at(-1) ?? base.last;
  return {
    id: await editionId(base.id, updates?.id),
    base: { id: base.id, end: base.last.date },
    updates,
    start: base.first.date,
    end: end.date,
    rate: exchange(end.quotes, 'CHF', 'EUR'),
    rows: ranking(base.first.quotes, end.quotes)
  };
}
