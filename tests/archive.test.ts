import { execFileSync } from 'node:child_process';
import { hash } from 'node:crypto';
import { afterEach, expect, it, vi } from 'vitest';
import { openArchive } from '../scripts/archive.ts';

const env = {
  MUNDIFLUX_ARCHIVE_TARGET: ['a'.repeat(20), 'c'.repeat(32), 'd'.repeat(32)].join(':'),
  SUPABASE_PROJECT_REF: 'a'.repeat(20), SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_example',
  MUNDIFLUX_STORAGE_EMAIL: 'archivo@example.invalid', MUNDIFLUX_STORAGE_PASSWORD: 'test-only',
  CLOUDFLARE_ACCOUNT_ID: 'c'.repeat(32), MUNDIFLUX_KV_ACCOUNT_ID: 'c'.repeat(32),
  CLOUDFLARE_KV_NAMESPACE_ID: 'd'.repeat(32), MUNDIFLUX_KV_TOKEN: 'kv-example'
};
const name = 'mundiflux-ensayo';
const sb = `https://${env.SUPABASE_PROJECT_REF}.supabase.co`;
const login = `${sb}/auth/v1/token?grant_type=password`;
const bucket = `${sb}/storage/v1/bucket/${name}`;
const kv = `https://api.cloudflare.com/client/v4/accounts/${env.MUNDIFLUX_KV_ACCOUNT_ID}/storage/kv/namespaces/${env.CLOUDFLARE_KV_NAMESPACE_ID}`;
const bytes = Buffer.from('archivo para el cierre');
const digest = hash('sha256', bytes);
const corrupt = Buffer.alloc(bytes.length, 1);
const limit = 25 * 1024 * 1024;
const keyFor = (sha: string) => `ensayo-00000000-0000-0000-0000-000000000000-${sha}.zip`;
const pathFor = (provider: string, method = 'GET', sha = digest) => provider === 'Supabase'
  ? `${sb}/storage/v1/object/${method === 'GET' ? 'authenticated/' : ''}${name}/${keyFor(sha)}`
  : `${kv}/values/${keyFor(sha)}`;
const payload = (data: Buffer) => new Response(new Uint8Array(data));

function stores(intercept?: (request: Request) => Response | undefined) {
  const primary = new Map<string, Buffer>();
  const replica = new Map<string, Buffer>();
  const calls: string[] = [];
  const mock = vi.fn(async (url: string, options: RequestInit) => {
    const request = new Request(url, options);
    const { headers, method } = request;
    calls.push(`${method} ${url}`);
    expect(request.redirect).toBe('error');
    if (url.startsWith(sb + '/')) {
      expect(headers.get('apikey')).toBe(env.SUPABASE_PUBLISHABLE_KEY);
      if (url === login) {
        expect(method).toBe('POST');
        expect(headers.has('authorization')).toBe(false);
        expect(await request.json()).toEqual({ email: env.MUNDIFLUX_STORAGE_EMAIL, password: env.MUNDIFLUX_STORAGE_PASSWORD });
        return intercept?.(request) ?? Response.json({ access_token: 'sesion-ficticia' });
      }
      expect(headers.get('authorization')).toBe('Bearer sesion-ficticia');
    } else {
      expect(url === kv || url.startsWith(`${kv}/values/`)).toBe(true);
      expect(headers.has('apikey')).toBe(false);
      expect(headers.get('authorization')).toBe('Bearer kv-example');
    }
    const response = intercept?.(request);
    if (response) return response;
    if (url === bucket) return Response.json({ id: name, public: false });
    if (url === kv) return Response.json({ success: true, result: { title: name } });
    const cloud = url.startsWith(kv + '/');
    const objects = cloud ? replica : primary;
    const key = url.slice(url.lastIndexOf('/') + 1);
    const sha = key.slice(-68, -4);
    expect(key).toBe(keyFor(sha));
    expect(sha).toMatch(/^[a-f0-9]{64}$/);
    expect(url).toBe(pathFor(cloud ? 'Cloudflare KV' : 'Supabase', method, sha));
    if (method === 'GET') {
      const data = objects.get(key);
      return data ? payload(data) : cloud ? new Response(null, { status: 404 })
        : Response.json({ statusCode: '404', error: 'Object not found' }, { status: 400 });
    }
    expect(method).toBe(cloud ? 'PUT' : 'POST');
    if (!cloud) expect(headers.get('x-upsert')).toBe('false');
    expect(objects.has(key)).toBe(false);
    const data = Buffer.from(await request.arrayBuffer());
    expect(hash('sha256', data)).toBe(sha);
    objects.set(key, data);
    return Response.json(cloud ? { success: true } : { Key: key });
  });
  vi.stubGlobal('fetch', mock);
  return { primary, replica, calls };
}

const preflight = [`POST ${login}`, `GET ${bucket}`, `GET ${kv}`];
const getPrimary = `GET ${pathFor('Supabase')}`;
const getReplica = `GET ${pathFor('Cloudflare KV')}`;
const putPrimary = `POST ${pathFor('Supabase', 'POST')}`;
const putReplica = `PUT ${pathFor('Cloudflare KV', 'PUT')}`;

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

it('guarda por huella en ambos proveedores y relee ambas copias antes de devolver', async () => {
  const { primary, replica, calls } = stores();
  const archive = await openArchive(env);
  await expect(archive.save(bytes)).resolves.toBeUndefined();
  for (const store of [primary, replica]) expect([...store]).toEqual([[keyFor(digest), bytes]]);
  expect(calls).toEqual([...preflight, getPrimary, getReplica, putPrimary, putReplica, getPrimary, getReplica]);
  await expect(archive.read(digest)).resolves.toEqual(bytes);
  expect(calls.slice(-2)).toEqual([getPrimary, getReplica]);
});

it('entrega a la restauración los bytes releídos de cada proveedor y su propia base', async () => {
  const { primary, replica, calls } = stores();
  const base = Buffer.from('software');
  const baseDigest = hash('sha256', base);
  for (const store of [primary, replica]) store.set(keyFor(baseDigest), Buffer.from(base));
  const verify = vi.fn();
  const archive = await openArchive(env);
  await expect(archive.save(bytes, { base, verify })).resolves.toBeUndefined();
  expect(verify.mock.calls).toEqual([['Supabase', bytes, base], ['Cloudflare KV', bytes, base]]);
  for (const index of [1, 2]) {
    const [first, second] = verify.mock.calls.map(call => call[index]);
    expect(first).not.toBe(second);
    for (const copy of [first, second]) expect(copy).not.toBe(index === 1 ? bytes : base);
  }
  expect(calls).toEqual([...preflight, getPrimary, getReplica, putPrimary, putReplica, getPrimary, getReplica,
    `GET ${pathFor('Supabase', 'GET', baseDigest)}`, `GET ${pathFor('Cloudflare KV', 'GET', baseDigest)}`]);
});

it.each(['Supabase', 'Cloudflare KV'])('no sustituye una base ausente de %s por la otra copia', async provider => {
  const { primary, replica, calls } = stores();
  const base = Buffer.from('software');
  const baseKey = keyFor(hash('sha256', base));
  (provider === 'Supabase' ? replica : primary).set(baseKey, base);
  const verify = vi.fn();
  const archive = await openArchive(env);
  await expect(archive.save(bytes, { base, verify })).rejects.toThrow(`${provider}: HTTP 404.`);
  expect(verify.mock.calls).toEqual(provider === 'Supabase' ? [] : [['Supabase', bytes, base]]);
  expect(calls.slice(preflight.length).filter(call => !call.startsWith('GET '))).toEqual([putPrimary, putReplica]);
  expect(primary.has(baseKey)).toBe(provider !== 'Supabase');
  expect(replica.has(baseKey)).toBe(provider !== 'Cloudflare KV');
});

it.each(['solo Supabase', 'solo KV', 'ambas'])('reanuda sin reescribir las copias idénticas: %s', async existing => {
  const { primary, replica, calls } = stores();
  const key = keyFor(digest);
  if (existing !== 'solo KV') primary.set(key, bytes);
  if (existing !== 'solo Supabase') replica.set(key, bytes);
  const archive = await openArchive(env);
  await expect(archive.save(bytes)).resolves.toBeUndefined();
  const writes = existing === 'ambas' ? [] : [existing === 'solo KV' ? putPrimary : putReplica];
  expect(calls).toEqual([...preflight, getPrimary, getReplica, ...writes, getPrimary, getReplica]);
  for (const store of [primary, replica]) expect([...store]).toEqual([[key, bytes]]);
});

it.each(['Supabase', 'Cloudflare KV'])('rechaza una copia previa corrupta en %s sin escribir en ningún origen', async provider => {
  const { primary, replica, calls } = stores();
  const store = provider === 'Supabase' ? primary : replica;
  store.set(keyFor(digest), corrupt);
  const archive = await openArchive(env);
  await expect(archive.save(bytes)).rejects.toThrow(`Copia incorrecta en ${provider}.`);
  expect([...store]).toEqual([[keyFor(digest), corrupt]]);
  expect(primary.size + replica.size).toBe(1);
  expect(calls).toEqual([...preflight, getPrimary, ...(provider === 'Supabase' ? [] : [getReplica])]);
});

it.each(['Supabase', 'Cloudflare KV'])('no sustituye una copia corrupta de %s en la lectura ni en la comprobación final', async provider => {
  let written = false;
  const { primary, replica, calls } = stores(request => {
    if (request.url === pathFor('Cloudflare KV', 'PUT') && request.method === 'PUT') written = true;
    if (written && request.method === 'GET' && request.url === pathFor(provider)) return payload(corrupt);
  });
  const archive = await openArchive(env);
  await expect(archive.save(bytes)).rejects.toThrow(`Copia incorrecta en ${provider}.`);
  await expect(archive.read(digest)).rejects.toThrow(`Copia incorrecta en ${provider}.`);
  expect(calls.filter(call => call === putPrimary || call === putReplica)).toEqual([putPrimary, putReplica]);
  for (const store of [primary, replica]) expect([...store]).toEqual([[keyFor(digest), bytes]]);
});

it('no recupera una copia ausente de KV desde Supabase ni espera en una lectura normal', async () => {
  const { primary, replica, calls } = stores();
  primary.set(keyFor(digest), bytes);
  const archive = await openArchive(env);
  await expect(archive.read(digest)).rejects.toThrow('Cloudflare KV: HTTP 404.');
  expect(calls).toEqual([...preflight, getPrimary, getReplica]);
  expect([...primary]).toEqual([[keyFor(digest), bytes]]);
  expect(replica.size).toBe(0);
});

it.each([400, 409])('ante un duplicado HTTP %s, comprueba qué guardó Supabase sin reescribir', async status => {
  let first = true;
  const { primary, replica, calls } = stores(request => {
    if (request.method === 'GET' && request.url === pathFor('Supabase') && first) {
      first = false;
      return new Response(null, { status: 404 });
    }
    if (request.method === 'POST' && request.url === pathFor('Supabase', 'POST')) {
      return Response.json({ statusCode: '409', error: 'Duplicate' }, { status });
    }
  });
  primary.set(keyFor(digest), bytes);
  const archive = await openArchive(env);
  await expect(archive.save(bytes)).resolves.toBeUndefined();
  expect(calls).toEqual([...preflight, getPrimary, getReplica, putPrimary, getPrimary, putReplica, getPrimary, getReplica]);
  for (const store of [primary, replica]) expect([...store]).toEqual([[keyFor(digest), bytes]]);
});

it('no completa KV si el duplicado de Supabase no contiene los bytes solicitados', async () => {
  const { primary, replica, calls } = stores(request => {
    if (request.method === 'POST' && request.url === pathFor('Supabase', 'POST')) {
      primary.set(keyFor(digest), corrupt);
      return Response.json({ statusCode: '400', error: 'Duplicate' }, { status: 400 });
    }
  });
  const archive = await openArchive(env);
  await expect(archive.save(bytes)).rejects.toThrow('Copia incorrecta en Supabase.');
  expect(calls).toEqual([...preflight, getPrimary, getReplica, putPrimary, getPrimary]);
  expect([...primary]).toEqual([[keyFor(digest), corrupt]]);
  expect(replica.size).toBe(0);
});

it.each([['Supabase', 400], ['Supabase', 403], ['Cloudflare KV', 403]] as const)('no interpreta un HTTP %s %s como ausencia', async (provider, status) => {
  const { primary, replica, calls } = stores(request => {
    if (request.url === pathFor(provider)) return Response.json({ statusCode: status === 403 ? '404' : '400', message: 'detalle privado' }, { status });
  });
  const archive = await openArchive(env);
  await expect(archive.save(bytes)).rejects.toThrow(`${provider}: HTTP ${status}.`);
  expect(calls).toEqual([...preflight, getPrimary, ...(provider === 'Supabase' ? [] : [getReplica])]);
  expect(primary.size + replica.size).toBe(0);
});

it('no escribe ni expone detalles ante un fallo de conexión en una consulta previa', async () => {
  const { primary, replica, calls } = stores(request => {
    if (request.url === pathFor('Cloudflare KV')) throw Error('detalle privado');
  });
  const archive = await openArchive(env);
  await expect(archive.save(bytes)).rejects.toThrow(/^Cloudflare KV: fallo de conexión\.$/);
  expect(calls).toEqual([...preflight, getPrimary, getReplica]);
  expect(primary.size + replica.size).toBe(0);
});

it('admite la importación directa del publicador con Node sin transformar tipos', () => {
  const url = new URL('../scripts/archive.ts', import.meta.url).href;
  expect(execFileSync(process.execPath, ['--input-type=module', '-e', `await import(${JSON.stringify(url)})`],
    { encoding: 'utf8', stdio: 'pipe' })).toBe('');
});

it.each([
  { MUNDIFLUX_ARCHIVE_TARGET: undefined }, { SUPABASE_PROJECT_REF: 'z'.repeat(20) },
  { MUNDIFLUX_KV_ACCOUNT_ID: 'f'.repeat(32) }, { CLOUDFLARE_KV_NAMESPACE_ID: 'e'.repeat(32) },
  { MUNDIFLUX_KV_ACCOUNT_ID: undefined }, { CLOUDFLARE_ACCOUNT_ID: 'b'.repeat(32) },
  { CLOUDFLARE_API_TOKEN: env.MUNDIFLUX_KV_TOKEN },
  { MUNDIFLUX_KV_TOKEN: '' }, { MUNDIFLUX_KV_TOKEN: 'token\ninvalid' }, { SUPABASE_PROJECT_REF: 'example.invalid/' },
  { CLOUDFLARE_KV_NAMESPACE_ID: '../otro' }, { SUPABASE_PUBLISHABLE_KEY: 'sb_secret_example' },
  { MUNDIFLUX_STORAGE_EMAIL: '' }, { MUNDIFLUX_STORAGE_PASSWORD: '' }
])('valida la configuración inválida antes de enviar credenciales: %j', async change => {
  const { calls } = stores();
  await expect(openArchive({ ...env, ...change })).rejects.toThrow('Configuración incompleta o inválida para el archivo de producción.');
  expect(calls).toEqual([]);
});

it('permite Pages en la cuenta exclusiva confirmada de KV con permisos separados', async () => {
  const { calls } = stores();
  await openArchive({ ...env, CLOUDFLARE_ACCOUNT_ID: env.MUNDIFLUX_KV_ACCOUNT_ID, CLOUDFLARE_API_TOKEN: 'pages-example' });
  expect(calls).toEqual(preflight);
});

it.each([undefined, ''])('usa la cuenta de KV exclusiva aunque no se configure Pages: %j', async pages => {
  const { calls } = stores();
  await expect(openArchive({ ...env, CLOUDFLARE_ACCOUNT_ID: pages })).resolves.toMatchObject({ read: expect.any(Function), save: expect.any(Function) });
  expect(calls).toEqual(preflight);
});

it.each([
  [login, Response.json({ access_token: '' }), 1, 'Sesión de Supabase no válida.'],
  [login, new Response('detalle privado', { status: 403 }), 1, 'Supabase: HTTP 403.'],
  [login, Response.redirect('https://otro.example.invalid/'), 1, 'Supabase: HTTP 302.'],
  [bucket, Response.json({ id: name, public: true }), 2, 'Se requiere el bucket privado mundiflux-ensayo.'],
  [kv, Response.json({ success: true, result: { title: 'otro' } }), 3, 'Se requiere el namespace mundiflux-ensayo de Cloudflare KV.']
] as const)('cierra el acceso ante un preflight fallido en %s', async (url, response, count, message) => {
  const { primary, replica, calls } = stores(request => request.url === url ? response : undefined);
  await expect(openArchive(env)).rejects.toThrow(message);
  expect(calls).toEqual(preflight.slice(0, count));
  expect(primary.size + replica.size).toBe(0);
});

it('rechaza huellas no canónicas y escrituras de más de 25 MiB sin consultar objetos', async () => {
  const { primary, replica, calls } = stores();
  const archive = await openArchive(env);
  for (const invalid of [digest.toUpperCase(), digest + '\n', digest.slice(1), '../' + digest]) {
    await expect(archive.read(invalid)).rejects.toThrow('Huella SHA-256 del archivo no válida.');
  }
  await expect(archive.save(Buffer.alloc(limit + 1))).rejects.toThrow('El archivo supera el límite de 25 MiB.');
  expect(calls).toEqual(preflight);
  expect(primary.size + replica.size).toBe(0);
});

it('permite guardar y recuperar exactamente 25 MiB', async () => {
  const { primary, replica } = stores();
  const maximum = Buffer.alloc(limit, 1);
  const sha = hash('sha256', maximum);
  const archive = await openArchive(env);
  await expect(archive.save(maximum)).resolves.toBeUndefined();
  expect((await archive.read(sha)).equals(maximum)).toBe(true);
  for (const store of [primary, replica]) expect([...store.keys()]).toEqual([keyFor(sha)]);
});

it('rechaza una respuesta de más de 25 MiB sin copiarla al otro proveedor', async () => {
  const { primary, replica, calls } = stores(request => request.url === pathFor('Supabase')
    ? new Response(new Uint8Array(limit + 1)) : undefined);
  const archive = await openArchive(env);
  await expect(archive.read(digest)).rejects.toThrow('Supabase: respuesta demasiado grande.');
  expect(calls).toEqual([...preflight, getPrimary]);
  expect(primary.size + replica.size).toBe(0);
});

it('no reintenta la escritura si KV no la confirma', async () => {
  const { primary, replica, calls } = stores(request => request.method === 'PUT' ? Response.json({ success: false }) : undefined);
  const archive = await openArchive(env);
  await expect(archive.save(bytes)).rejects.toThrow('Cloudflare KV no confirmó la escritura.');
  expect(calls).toEqual([...preflight, getPrimary, getReplica, putPrimary, putReplica]);
  expect([...primary]).toEqual([[keyFor(digest), bytes]]);
  expect(replica.size).toBe(0);
});

it.each([true, false])('tras escribir en KV, un 404 de propagación tiene un solo reintento de lectura (visible: %s)', async visible => {
  vi.useFakeTimers();
  let written = false;
  let misses = 0;
  const { primary, replica, calls } = stores(request => {
    if (request.method === 'PUT') written = true;
    if (written && request.url === pathFor('Cloudflare KV') && request.method === 'GET' && (++misses === 1 || !visible)) {
      return new Response(null, { status: 404 });
    }
  });
  const archive = await openArchive(env);
  const result = archive.save(bytes).then(() => undefined, (error: unknown) => error);
  await vi.advanceTimersByTimeAsync(64_999);
  expect(misses).toBe(1);
  await vi.advanceTimersByTimeAsync(1);
  if (visible) expect(await result).toBeUndefined();
  else expect(await result).toMatchObject({ message: 'Cloudflare KV: HTTP 404.' });
  expect(calls).toEqual([...preflight, getPrimary, getReplica, putPrimary, putReplica, getPrimary, getReplica, getReplica]);
  for (const store of [primary, replica]) expect([...store]).toEqual([[keyFor(digest), bytes]]);
});
