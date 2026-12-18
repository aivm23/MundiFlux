import { createHash, hash } from 'node:crypto';
import { cpSync, readFileSync, readdirSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import type { Edition } from './pilot.ts';

function snapshot(root: string) {
  const files = new Map<string, Buffer>();
  const seal = createHash('sha256');
  const paths = readdirSync(root, { recursive: true, withFileTypes: true })
    .filter(file => file.isFile()).map(file => join(file.parentPath, file.name)).sort();
  for (const path of paths) {
    const name = '/' + relative(root, path).split(sep).join('/');
    const bytes = readFileSync(path);
    files.set(name, bytes);
    seal.update(name).update('\0').update(hash('sha256', bytes));
  }
  return { files, checksum: seal.digest('hex') };
}

type Archive = ReturnType<typeof archiveSite>;

function verified(archive: Archive) {
  const copy = snapshot(archive.root);
  if (copy.checksum !== archive.checksum) throw new Error('Copia no íntegra.');
  return copy.files;
}

export function archiveSite(edition: Edition, build: string, root: string) {
  const { files, checksum } = snapshot(build);
  const original = [...files].filter(([path]) => path.endsWith('.zip'));
  if (original.length !== 1 || hash('sha256', original[0][1]) !== edition.id) {
    throw new Error('El ZIP de la compilación no corresponde al corte.');
  }
  for (const lang of ['es', 'en']) {
    if (!files.get(`/${lang}/fx/index.html`)?.includes(edition.id)) {
      throw new Error(`El HTML de ${lang} no corresponde al corte.`);
    }
  }
  cpSync(build, root, { recursive: true, force: false, errorOnExist: true });
  const archive = Object.freeze({ root, checksum, edition: edition.id, cutoff: edition.sessions.at(-1)!.date });
  verified(archive);
  return archive;
}

// Single-process rehearsal only. The browser reads one in-memory tree, never a live deployment.
export class PilotSite {
  private files = new Map<string, Buffer>();
  private current = { generation: 0, edition: '', cutoff: '' };
  private activated = new Set<string>();

  get state() { return { ...this.current }; }

  read(path: string) {
    const bytes = this.files.get(path);
    return bytes && Buffer.from(bytes);
  }

  prepare(archive: Archive) {
    if (archive.cutoff <= this.current.cutoff) throw new Error('El corte no avanza.');
    return this.stage(archive);
  }

  restore(archive: Archive) {
    if (!this.activated.has(archive.checksum)) throw new Error('Edición sin activación previa.');
    return this.stage(archive);
  }

  private stage(archive: Archive) {
    const { generation } = this.current;
    const next = verified(archive);
    const bridge = new Map(this.files);
    for (const [path, bytes] of next) {
      if (!path.startsWith('/_app/immutable/')) continue;
      const existing = bridge.get(path);
      if (existing && !existing.equals(bytes)) throw new Error(`Conflicto de recurso inmutable: ${path}`);
      bridge.set(path, bytes);
    }
    this.files = bridge;
    return () => {
      if (generation !== this.current.generation) throw new Error('Generación obsoleta.');
      // Other previews may have exposed new immutable assets since this one was staged.
      for (const [path, bytes] of this.files) {
        if (path.startsWith('/_app/immutable/')) next.set(path, bytes);
      }
      this.files = next;
      this.current = { generation: generation + 1, edition: archive.edition, cutoff: archive.cutoff };
      this.activated.add(archive.checksum);
    };
  }
}
