import { spawnSync } from 'node:child_process';
import { hash } from 'node:crypto';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, it } from 'vitest';

const workflow = readFileSync(new URL('../.github/workflows/produccion.yml', import.meta.url), 'utf8');
const legacy = ['CLOUDFLARE_ACCOUNT_ID', 'MUNDIFLUX_KV_ACCOUNT_ID', 'CLOUDFLARE_KV_NAMESPACE_ID', 'SUPABASE_PROJECT_REF'];
const target = ['x'.repeat(20), 'a'.repeat(32), 'b'.repeat(32)].join(':');
const pin = hash('sha256', target);

it('solo habilita release con main y la etiqueta anotada en el mismo commit', () => {
  const gate = workflow.match(/\n  authorize:\n([\s\S]+?)\n  publish:\n/)?.[1];
  expect(gate).toBeDefined();
  expect(gate).toContain('permissions: { contents: read, deployments: read }');
  expect(gate).not.toMatch(/environment:|secrets\.|: write|pnpm |npm /);
  expect(gate).toContain('persist-credentials: false');
  expect(workflow).toContain('  publish:\n    needs: authorize\n');
  const script = gate!.split(/run: (?:&verify_production )?\|\n/)[1];
  const sha = 'a'.repeat(40);
  const other = 'b'.repeat(40);
  for (const [head, main, tagged, workflowSha, expected] of [
    [sha, sha, sha, sha, 0], [other, sha, sha, sha, 1], [sha, other, sha, sha, 1],
    [sha, sha, other, sha, 1], [sha, sha, '', sha, 1], [sha, sha, sha, other, 1]
  ] as const) {
    const git = `git() {
      case "$*" in
        'rev-parse HEAD') echo '${head}';;
        'merge-base --is-ancestor ${sha} ${sha}') return 0;;
        'show HEAD:package.json') echo '{"version":"1.0.1"}';;
        'ls-remote https://github.com/aivm23/MundiFlux.git refs/heads/main refs/tags/v1.0.1^{}')
          printf '%s\\trefs/heads/main\\n%s\\trefs/tags/v1.0.1^{}\\n' '${main}' '${tagged}';;
        *) exit 2;;
      esac
    }`;
    const result = spawnSync('/usr/bin/bash', ['--noprofile', '--norc', '-eo', 'pipefail', '-c',
      `unset GITHUB_PERSONAL_ACCESS_TOKEN GH_TOKEN GITHUB_TOKEN; ${git}\n${script}`], {
      env: { PATH: '/usr/bin:/bin', GITHUB_SHA: sha, GITHUB_WORKFLOW_SHA: workflowSha,
        OPERATION: 'release', GITHUB_OUTPUT: '/dev/null' }, encoding: 'utf8'
    });
    expect([result.status, result.stdout, result.stderr]).toEqual([expected, '', '']);
  }
});

it('runs daily from the deployed annotated tag after an ordinary main commit', () => {
  const script = workflow.split('\n  publish:\n')[0].split(/run: (?:&verify_production )?\|\n/)[1];
  const main = 'b'.repeat(40);
  const release = 'a'.repeat(40);
  const dir = mkdtempSync(join(tmpdir(), 'mundiflux-gate-'));
  const output = join(dir, 'output');
  try {
    for (const [deployed, tagged, state, expected, fault] of [
      [release, release, 'success', 0], [main, release, 'success', 1],
      [release, main, 'success', 1], [release, release, 'in_progress', 1],
      [release, release, 'success', 1, 'version'], [release, release, 'success', 1, 'empty'],
      [release, release, 'success', 1, 'malformed status'],
      [release, release, 'success', 1, 'no status'], [release, release, 'success', 0, 'inactive'],
      [release, release, 'success', 0, 'retry'], [release, release, 'success', 1, 'retry changed']
    ] as const) {
      const version = fault === 'version' ? 'v1.0.0' : 'v1.0.1';
      const records = fault === 'empty' ? [] : [{ id: 9, sha: deployed, payload: { version } }];
      const previous = fault === 'no status' ? [] : fault === 'inactive' ? [{ state: 'inactive' }] : [{}];
      if (fault === 'malformed status' || fault === 'no status' || fault === 'inactive') records.unshift({ ...records[0], id: 10 });
      const retry = fault === 'retry' || fault === 'retry changed';
      writeFileSync(output, '');
      const commands = `git() {
        case "$*" in
          'rev-parse HEAD') echo '${retry ? release : main}';;
          'show HEAD:package.json') echo '{"version":"1.0.1"}';;
          'ls-remote https://github.com/aivm23/MundiFlux.git refs/heads/main refs/tags/v1.0.1^{}')
            printf '%s\\trefs/heads/main\\n%s\\trefs/tags/v1.0.1^{}\\n' '${main}' '${tagged}';;
          'merge-base --is-ancestor ${release} ${main}') return 0;;
          *) exit 2;;
        esac
      }
      gh() {
        case "$*" in
          'api repos/aivm23/MundiFlux/deployments?environment=production&per_page=100')
            echo '${JSON.stringify(records)}';;
          'api repos/aivm23/MundiFlux/deployments/10/statuses?per_page=100') echo '${JSON.stringify(previous)}';;
          'api repos/aivm23/MundiFlux/deployments/9/statuses?per_page=100') echo '[{"state":"${state}"}]';;
          *) exit 2;;
        esac
      }`;
      const result = spawnSync('/usr/bin/bash', ['--noprofile', '--norc', '-eo', 'pipefail', '-c',
        `unset GITHUB_PERSONAL_ACCESS_TOKEN GH_TOKEN GITHUB_TOKEN; ${commands}\n${script}`], {
        env: { PATH: '/usr/bin:/bin', OPERATION: 'daily', GITHUB_SHA: main, GITHUB_WORKFLOW_SHA: main, GITHUB_OUTPUT: output,
          AUTHORIZED_SOFTWARE: retry ? fault === 'retry' ? release : main : undefined },
        encoding: 'utf8'
      });
      expect([result.status, result.stdout, result.stderr], fault).toEqual([expected, '', '']);
      expect(readFileSync(output, 'utf8'), fault).toBe(expected ? '' : `sha=${release}\n`);
    }
    expect(workflow).toContain('ref: ${{ needs.authorize.outputs.sha }}');
    expect(workflow).toContain('MUNDIFLUX_SOFTWARE_SHA: ${{ needs.authorize.outputs.sha }}');
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

it('admits a rerun only after verifying that every previous attempt stopped before publishing', () => {
  const [gate, publish] = workflow.split('\n  publish:\n');
  const guard = publish.match(/id: retry\n([\s\S]+?)\n      - uses:/)?.[1];
  expect(guard).toBeDefined();
  expect(gate).toContain('run: &verify_production |');
  expect(publish).toContain('actions: read');
  expect(publish.match(/if: github.run_attempt != '1'/g)).toHaveLength(2);
  expect(publish).toContain('AUTHORIZED_SOFTWARE: ${{ needs.authorize.outputs.sha }}');
  expect(publish.indexOf('run: *verify_production')).toBeGreaterThan(publish.indexOf('actions/checkout@'));
  expect(publish.indexOf('run: *verify_production')).toBeLessThan(publish.indexOf('pnpm install'));
  expect(workflow).not.toContain("github.run_attempt == '1'");
  const script = guard!.split('run: |\n')[1];
  const main = 'b'.repeat(40);
  const step = 'Recuperar, verificar, respaldar y publicar solo si procede';
  expect(publish).toContain(`- name: ${step}\n`);
  for (const [outcomes, expected] of [
    [['skipped'], 0], [['skipped', 'skipped'], 0], [['failure', 'skipped'], 1],
    [['success'], 1], [['cancelled'], 1], [['missing'], 1], [['other sha'], 1]
  ] as const) {
    const replies = outcomes.map((outcome, i) => {
      const job = { name: 'publish', run_id: 42, run_attempt: i + 1, status: 'completed', conclusion: 'failure',
        head_sha: outcome === 'other sha' ? 'c'.repeat(40) : main,
        steps: [{ number: 2, status: 'completed', name: 'Run actions/checkout', conclusion: 'failure' },
          ...outcome === 'missing' ? [] : [{ number: 9, name: step, status: 'completed',
            conclusion: outcome === 'other sha' ? 'skipped' : outcome }]] };
      return `'api repos/aivm23/MundiFlux/actions/runs/42/attempts/${i + 1}/jobs?per_page=100') echo '${JSON.stringify({ total_count: 1, jobs: [job] })}';;`;
    });
    const result = spawnSync('/usr/bin/bash', ['--noprofile', '--norc', '-eo', 'pipefail', '-c',
      `unset GITHUB_PERSONAL_ACCESS_TOKEN GH_TOKEN GITHUB_TOKEN; gh() { case "$*" in ${replies.join('\n')} *) exit 2;; esac; }\n${script}`], {
      env: { PATH: '/usr/bin:/bin', GITHUB_SHA: main, GITHUB_WORKFLOW_SHA: main, GITHUB_RUN_ID: '42',
        GITHUB_RUN_ATTEMPT: String(outcomes.length + 1) }, encoding: 'utf8'
    });
    expect([result.status, result.stdout, result.stderr], outcomes.join()).toEqual([expected, '', '']);
  }
});

it('keeps the tagged checkout intact and selects a verified publisher for the v1.0.1 transition only', () => {
  const step = workflow.match(/\n        id: publisher\n([\s\S]+?)\n      - uses:/)?.[1];
  expect(step).toBeDefined();
  expect(step).not.toContain('secrets.');
  expect(step).toContain('SOFTWARE: ${{ needs.authorize.outputs.sha }}');
  expect(workflow).toContain('PUBLISHER: ${{ steps.publisher.outputs.path }}');
  expect(workflow).toContain('node "$PUBLISHER" production "$OPERATION"');
  const script = step!.split('run: |\n')[1];
  const legacy = script.match(/\$SOFTWARE == ([a-f0-9]{40})/)![1];
  const main = 'b'.repeat(40);
  const dir = mkdtempSync(join(tmpdir(), 'mundiflux-publisher-'));
  const output = join(dir, 'output');
  try {
    for (const [operation, software, trigger, head, expected] of [
      ['release', main, main, main, 0], ['daily', legacy, legacy, legacy, 0],
      ['daily', 'c'.repeat(40), main, 'c'.repeat(40), 0], ['daily', legacy, main, main, 1],
      ['daily', legacy, main, legacy, 1]
    ] as const) {
      writeFileSync(output, '');
      const commands = `git() {
        case "$*" in
          'rev-parse HEAD') echo '${head}';;
          'archive HEAD scripts src/lib package.json') tar -cf - scripts/release.ts;;
          *) exit 2;;
        esac
      }`;
      const result = spawnSync('/usr/bin/bash', ['--noprofile', '--norc', '-eo', 'pipefail', '-c',
        `unset GITHUB_PERSONAL_ACCESS_TOKEN GH_TOKEN GITHUB_TOKEN; ${commands}\n${script}`], {
        env: { PATH: '/usr/bin:/bin', OPERATION: operation, GITHUB_SHA: trigger, SOFTWARE: software,
          GITHUB_OUTPUT: output, RUNNER_TEMP: dir }, encoding: 'utf8'
      });
      expect([result.status, result.stdout, result.stderr]).toEqual([expected, '', '']);
      expect(readFileSync(output, 'utf8')).toBe(expected ? '' : 'path=scripts/release.ts\n');
    }
    // A different publisher in place of the pinned legacy file must fail before adaptation.
    expect(readFileSync(join(dir, 'publisher/scripts/release.ts'))).toEqual(readFileSync('scripts/release.ts'));
  } finally {
    rmSync(dir, { recursive: true, force: true });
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
  const block = workflow.match(/test "\$\{\{ [^\n]+ \}\}" = true\n([\s\S]+?)\n +node "\$PUBLISHER" production "\$OPERATION"\s*$/);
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
