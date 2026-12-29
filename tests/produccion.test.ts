import { spawnSync } from 'node:child_process';
import { hash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { expect, it } from 'vitest';

const workflow = readFileSync(new URL('../.github/workflows/produccion.yml', import.meta.url), 'utf8');
const legacy = ['CLOUDFLARE_ACCOUNT_ID', 'MUNDIFLUX_KV_ACCOUNT_ID', 'CLOUDFLARE_KV_NAMESPACE_ID', 'SUPABASE_PROJECT_REF'];
const target = ['x'.repeat(20), 'a'.repeat(32), 'b'.repeat(32)].join(':');
const pin = hash('sha256', target);

it('solo habilita producción en el primer intento con main y la etiqueta anotada en el mismo commit', () => {
  const gate = workflow.match(/\n  authorize:\n([\s\S]+?)\n  publish:\n/)?.[1];
  expect(gate).toBeDefined();
  expect(gate).toContain('permissions: { contents: read }');
  expect(gate).not.toMatch(/environment:|secrets\.|deployments:|pnpm |npm /);
  expect(gate).toContain('persist-credentials: false');
  expect(workflow).toContain("  publish:\n    needs: authorize\n    if: github.run_attempt == '1'");
  const script = gate!.split('run: |\n')[1];
  const sha = 'a'.repeat(40);
  const other = 'b'.repeat(40);
  for (const [head, main, tagged, workflowSha, expected] of [
    [sha, sha, sha, sha, 0], [other, sha, sha, sha, 1], [sha, other, sha, sha, 1],
    [sha, sha, other, sha, 1], [sha, sha, '', sha, 1], [sha, sha, sha, other, 1]
  ] as const) {
    const git = `git() {
      case "$*" in
        'rev-parse HEAD') echo '${head}';;
        'show HEAD:package.json') echo '{"version":"1.0.1"}';;
        'ls-remote https://github.com/aivm23/MundiFlux.git refs/heads/main refs/tags/v1.0.1^{}')
          printf '%s\\trefs/heads/main\\n%s\\trefs/tags/v1.0.1^{}\\n' '${main}' '${tagged}';;
        *) exit 2;;
      esac
    }`;
    const result = spawnSync('/usr/bin/bash', ['--noprofile', '--norc', '-eo', 'pipefail', '-c',
      `unset GITHUB_PERSONAL_ACCESS_TOKEN GH_TOKEN GITHUB_TOKEN; ${git}\n${script}`], {
      env: { PATH: '/usr/bin:/bin', GITHUB_SHA: sha, GITHUB_WORKFLOW_SHA: workflowSha }, encoding: 'utf8'
    });
    expect([result.status, result.stdout, result.stderr]).toEqual([expected, '', '']);
  }
});

it('limita a una creación el cliente de Pages que usará el paso privilegiado', () => {
  const setup = workflow.split('npm install --prefix "$RUNNER_TEMP/pages"')[1].split('        env:')[0];
  expect(setup).toContain('wrangler@4.157.0');
  expect(setup).toContain('$(realpath "$(command -v wrangler)")');
  const before = setup.indexOf('2c42bd42760a75b9c57042a0b6d88170c31fc9ea7d154a18a8a8b328bfaeea55');
  const limit = setup.indexOf('s/MAX_DEPLOYMENT_ATTEMPTS = 3;/MAX_DEPLOYMENT_ATTEMPTS = 1;/');
  const after = setup.indexOf('5454f7723d45df33eeb0f46940a9c9de4abd378103823dd0f6cdce7e1c4b8799');
  expect(before).toBeGreaterThan(0);
  expect(limit).toBeGreaterThan(before);
  expect(after).toBeGreaterThan(limit);
  expect(setup.match(/sha256sum --check --status/g)).toHaveLength(2);
});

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
