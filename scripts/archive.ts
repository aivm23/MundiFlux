import { hash } from 'node:crypto';

const name = 'mundiflux-ensayo';
const zipLimit = 25 * 1024 * 1024;
const metadataLimit = 64 * 1024;
const key = (digest: string) => `ensayo-00000000-0000-0000-0000-000000000000-${digest}.zip`;
const sha = (data: Uint8Array) => hash('sha256', data);
const bearer = /^[A-Za-z0-9._~+/-]+=*$/;
type Provider = 'Supabase' | 'Cloudflare KV';
type Recovery = {
  base?: Buffer;
  verify(provider: Provider, stored: Buffer, base?: Buffer): void | Promise<void>;
};

class ArchiveError extends Error {}
class HttpError extends ArchiveError {
  readonly status: number;
  constructor(provider: Provider, status: number) {
    super(`${provider}: HTTP ${status}.`);
    this.status = status;
  }
}

async function responseBytes(provider: Provider, response: Response, limit: number): Promise<Buffer> {
  const chunks: Uint8Array[] = [];
  if (response.body) {
    for await (const part of response.body) {
      limit -= part.byteLength;
      if (limit < 0) throw new ArchiveError(`${provider}: respuesta demasiado grande.`);
      chunks.push(part);
    }
  }
  return Buffer.concat(chunks);
}

// Storage puede envolver la ausencia o el duplicado en un HTTP 400.
function storageStatus(bytes: Buffer, method?: string): number {
  try {
    const error = JSON.parse(bytes.toString());
    const code = error?.statusCode;
    if (method === 'POST') {
      if (code === '409' || code === 409 || error?.error === 'Duplicate' || error?.code === 'ResourceAlreadyExists') return 409;
    } else if (code === '404' || code === 404) return 404;
  } catch { /* Un cuerpo no reconocido conserva el HTTP 400. */ }
  return 400;
}

async function request(provider: Provider, url: string, options: RequestInit, limit = metadataLimit, storageObject = false) {
  try {
    const response = await fetch(url, { ...options, redirect: 'error', signal: AbortSignal.timeout(30_000) });
    if (response.ok) return await responseBytes(provider, response, limit);
    if (response.status === 400 && storageObject) {
      const bytes = await responseBytes(provider, response, metadataLimit);
      throw new HttpError(provider, storageStatus(bytes, options.method));
    }
    await response.body?.cancel();
    throw new HttpError(provider, response.status);
  } catch (error) {
    // No propagar respuestas ni excepciones de red, que pueden contener credenciales.
    if (error instanceof ArchiveError) throw error;
    throw new ArchiveError(`${provider}: fallo de conexión.`);
  }
}

async function metadata(provider: Provider, url: string, options: RequestInit) {
  const bytes = await request(provider, url, options);
  try { return JSON.parse(bytes.toString()); }
  catch { throw new ArchiveError(`${provider}: metadatos inválidos.`); }
}

export function archiveConfig(env: NodeJS.ProcessEnv) {
  const ref = env.SUPABASE_PROJECT_REF;
  const apikey = env.SUPABASE_PUBLISHABLE_KEY;
  const email = env.MUNDIFLUX_STORAGE_EMAIL;
  const password = env.MUNDIFLUX_STORAGE_PASSWORD;
  const account = env.MUNDIFLUX_KV_ACCOUNT_ID;
  const namespace = env.CLOUDFLARE_KV_NAMESPACE_ID;
  const token = env.MUNDIFLUX_KV_TOKEN;
  if (!ref || !/^[a-z0-9]{20}$/.test(ref) || !apikey || !/^sb_publishable_[A-Za-z0-9_-]+$/.test(apikey) ||
      !email?.trim() || !password || !account || !/^[a-f0-9]{32}$/.test(account) ||
      (env.CLOUDFLARE_ACCOUNT_ID && env.CLOUDFLARE_ACCOUNT_ID !== account) ||
      !namespace || !/^[a-f0-9]{32}$/.test(namespace) ||
      !token || !bearer.test(token) || token === env.CLOUDFLARE_API_TOKEN?.trim() ||
      env.MUNDIFLUX_ARCHIVE_TARGET !== `${ref}:${account}:${namespace}`) {
    throw new ArchiveError('Configuración incompleta o inválida para el archivo de producción.');
  }

  return { ref, apikey, email, password, account, namespace, token };
}

export async function openArchive(env: NodeJS.ProcessEnv) {
  const { ref, apikey, email, password, account, namespace, token } = archiveConfig(env);
  const sb = `https://${ref}.supabase.co`;
  const kv = `https://api.cloudflare.com/client/v4/accounts/${account}/storage/kv/namespaces/${namespace}`;
  const session = await metadata('Supabase', `${sb}/auth/v1/token?grant_type=password`, {
    method: 'POST', headers: { apikey, 'content-type': 'application/json' }, body: JSON.stringify({ email, password })
  });
  if (typeof session?.access_token !== 'string' || !bearer.test(session.access_token)) {
    throw new ArchiveError('Sesión de Supabase no válida.');
  }
  const storageHeaders = { apikey, authorization: `Bearer ${session.access_token}` };
  const kvHeaders = { authorization: `Bearer ${token}` };
  const bucket = await metadata('Supabase', `${sb}/storage/v1/bucket/${name}`, { headers: storageHeaders });
  if (bucket?.id !== name || bucket.public !== false) throw new ArchiveError(`Se requiere el bucket privado ${name}.`);
  const space = await metadata('Cloudflare KV', kv, { headers: kvHeaders });
  if (space?.success !== true || space.result?.title !== name) {
    throw new ArchiveError(`Se requiere el namespace ${name} de Cloudflare KV.`);
  }

  async function readCopy(provider: Provider, digest: string, expected?: Uint8Array): Promise<Buffer> {
    const object = key(digest);
    const limit = expected?.byteLength ?? zipLimit;
    const copy = provider === 'Supabase'
      ? await request(provider, `${sb}/storage/v1/object/authenticated/${name}/${object}`, { headers: storageHeaders }, limit, true)
      : await request(provider, `${kv}/values/${object}`, { headers: kvHeaders }, limit);
    if (sha(copy) !== digest || (expected && !copy.equals(expected))) {
      throw new ArchiveError(`Copia incorrecta en ${provider}.`);
    }
    return copy;
  }

  async function hasCopy(provider: Provider, digest: string, expected: Uint8Array): Promise<boolean> {
    try {
      await readCopy(provider, digest, expected);
      return true;
    } catch (error) {
      if (error instanceof HttpError && error.status === 404) return false;
      throw error;
    }
  }

  async function readPair(digest: string, expected?: Uint8Array, kvWritten = false) {
    const primary = await readCopy('Supabase', digest, expected);
    let replica: Buffer;
    try {
      replica = await readCopy('Cloudflare KV', digest, expected);
    } catch (error) {
      if (!kvWritten || !(error instanceof HttpError) || error.status !== 404) throw error;
      // Solo esperar la propagación después de una escritura confirmada en KV.
      await new Promise(resolve => setTimeout(resolve, 65_000));
      replica = await readCopy('Cloudflare KV', digest, expected);
    }
    if (!primary.equals(replica)) throw new ArchiveError('Las copias del archivo no coinciden.');
    return { Supabase: primary, 'Cloudflare KV': replica };
  }

  return {
    async read(digest: string): Promise<Buffer> {
      if (!/^[a-f0-9]{64}$/.test(digest)) throw new ArchiveError('Huella SHA-256 del archivo no válida.');
      return (await readPair(digest)).Supabase;
    },
    async save(bytes: Buffer, recovery?: Recovery): Promise<void> {
      if (bytes.length > zipLimit) throw new ArchiveError('El archivo supera el límite de 25 MiB.');
      const body = new Uint8Array(bytes);
      const digest = sha(body);
      const object = key(digest);
      const hasPrimary = await hasCopy('Supabase', digest, body);
      const hasReplica = await hasCopy('Cloudflare KV', digest, body);
      if (!hasPrimary) {
        try {
          await request('Supabase', `${sb}/storage/v1/object/${name}/${object}`, {
            method: 'POST', headers: { ...storageHeaders, 'content-type': 'application/zip', 'x-upsert': 'false' }, body
          }, metadataLimit, true);
        } catch (error) {
          if (!(error instanceof HttpError) || error.status !== 409) throw error;
          await readCopy('Supabase', digest, body);
        }
      }
      if (!hasReplica) {
        const written = await metadata('Cloudflare KV', `${kv}/values/${object}`, {
          method: 'PUT', headers: { ...kvHeaders, 'content-type': 'application/octet-stream' }, body
        });
        if (written?.success !== true) throw new ArchiveError('Cloudflare KV no confirmó la escritura.');
      }
      const copies = await readPair(digest, body, !hasReplica);
      if (recovery) {
        const baseDigest = recovery.base && sha(recovery.base);
        for (const provider of ['Supabase', 'Cloudflare KV'] as const) {
          const base = baseDigest ? await readCopy(provider, baseDigest, recovery.base) : undefined;
          await recovery.verify(provider, copies[provider], base);
        }
      }
    }
  };
}
