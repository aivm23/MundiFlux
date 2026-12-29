import { spawnSync } from 'node:child_process';
import { hash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';

const workflow = readFileSync(new URL('../.github/workflows/produccion.yml', import.meta.url), 'utf8');
const legacy = ['CLOUDFLARE_ACCOUNT_ID', 'MUNDIFLUX_KV_ACCOUNT_ID', 'CLOUDFLARE_KV_NAMESPACE_ID', 'SUPABASE_PROJECT_REF'];
const target = ['x'.repeat(20), 'a'.repeat(32), 'b'.repeat(32)].join(':');
const pin = hash('sha256', target);

it('no expone referencias en el encabezado ni admite la configuración anterior junto con la huella', () => {
  for (const name of legacy) expect(workflow).not.toMatch(new RegExp(`^\\s+${name}:`, 'm'));
  expect(workflow).toContain('MUNDIFLUX_TARGET_SHA256: ${{ vars.MUNDIFLUX_TARGET_SHA256 }}');
  expect(workflow).toContain('test "${{ ' + legacy.map(name => `!vars.${name}`).join(' && ') + ' }}" = true');
});

// Run only the destination checks, never the publisher or the Actions expression.
function check(secret: string, fingerprint: string, operation = 'daily') {
  const block = workflow.match(/test "\$\{\{ [^\n]+ \}\}" = true\n([\s\S]+?)\n +node scripts\/release\.ts production "\$OPERATION"\s*$/);
  if (!block || block[1].includes('node ')) throw Error('No se pudo aislar la comprobación de destinos.');
  const script = 'unset GITHUB_PERSONAL_ACCESS_TOKEN GH_TOKEN GITHUB_TOKEN; ' + block[1] + `\n test "$SUPABASE_PROJECT_REF:$MUNDIFLUX_KV_ACCOUNT_ID:$CLOUDFLARE_KV_NAMESPACE_ID" = "${target}" || exit 2
    test "$CLOUDFLARE_ACCOUNT_ID" = "$MUNDIFLUX_KV_ACCOUNT_ID" || exit 2
    test "$OPERATION" = "${operation}" || exit 2`;
  const { status, stdout, stderr } = spawnSync('/usr/bin/bash', ['--noprofile', '--norc', '-eo', 'pipefail', '-c', script], {
    env: { PATH: '/usr/bin:/bin', OPERATION: operation, MUNDIFLUX_ARCHIVE_TARGET: secret, MUNDIFLUX_TARGET_SHA256: fingerprint },
    encoding: 'utf8'
  });
  return [status, stdout, stderr];
}

it.each(['daily', 'release'])('entrega los destinos exactos sin imprimirlos en %s', operation => {
  expect(check(target, pin, operation)).toEqual([0, '', '']);
});

it.each(['x', 'a', 'b'])('rechaza un cambio de mayúsculas en el campo %s', letter => {
  const drift = target.replace(letter, letter.toUpperCase());
  expect(check(target, hash('sha256', drift))).toEqual([1, '', '']);
  expect(check(drift, hash('sha256', drift))).toEqual([1, '', '']);
});

it('no publica sin huella independiente o si se altera su escritura', () => {
  expect(check(target, '')).toEqual([1, '', '']);
  expect(check(target, pin.toUpperCase())).toEqual([1, '', '']);
});
