// PRIV-A-47: shape of the first web CI pipeline. GitHub is not reachable from the build, so what the workflow must
// contain is pinned here (no YAML library: the file is small and indentation-regular, see steps()).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const FILE = path.join(root, '.github/workflows/ci.yml');
const text = () => { assert.ok(existsSync(FILE), `missing ${FILE}`); return readFileSync(FILE, 'utf8'); };

/** Steps of a job as raw text blocks, in order. Jobs are 2-space keys under `jobs:`, steps start with `      - `. */
function steps(job) {
  const lines = text().split('\n');
  const start = lines.findIndex(l => l === `  ${job}:`);
  assert.ok(start >= 0, `job '${job}' not found`);
  const out = [];
  for (let i = start + 1; i < lines.length; i++) {
    if (/^  [a-z0-9-]+:\s*$/.test(lines[i])) break;
    if (/^      - /.test(lines[i])) out.push([]);
    if (out.length) out.at(-1).push(lines[i]);
  }
  return out.map(b => b.join('\n'));
}
const indexOf = (list, needle) => list.findIndex(s => s.includes(needle));

test('the build job installs from the lock file, then builds, checks i18n and runs Karma, in that order', () => {
  const s = steps('build-test');
  const order = ['npm ci', 'npm run build', 'npm run i18n:check', 'npm run test:scripts', 'ng test'].map(n => indexOf(s, n));
  assert.ok(order.every(i => i >= 0), `a step is missing: ${order}`);
  assert.deepEqual(order, [...order].sort((a, b) => a - b), 'order must be install, build, i18n, script tests, Karma');
});

test('the build step reports the initial bundle size and fails on a budget warning (the budget is warning-only in angular.json)', () => {
  const build = steps('build-test')[indexOf(steps('build-test'), 'npm run build')];
  assert.match(build, /shell: bash/, 'pipefail needs an explicit bash shell');
  assert.match(build, /tee /);
  assert.match(build, /Initial total/);
  assert.match(build, /exceeded maximum budget/);
  assert.match(build, /GITHUB_STEP_SUMMARY/);
});

test('Karma runs headless once, with the committed CI config', () => {
  const karma = steps('build-test')[indexOf(steps('build-test'), 'ng test')];
  assert.match(karma, /--watch=false/);
  assert.match(karma, /--karma-config=karma\.ci\.conf\.js/);
  const conf = readFileSync(path.join(root, 'karma.ci.conf.js'), 'utf8');
  assert.match(conf, /ChromeHeadless/);
  assert.match(conf, /--no-sandbox/);
  assert.match(conf, /singleRun:\s*true/);
});

test('the audit job runs the gate on the lock file, with no secret', () => {
  const s = steps('dependency-audit');
  assert.ok(indexOf(s, 'npm run audit:gate') >= 0);
  assert.ok(!text().includes('secrets.'), 'the pipeline must work without any secret');
});

test('Node is pinned to a version Angular 17 supports (^18.13 or ^20.9), exactly', () => {
  for (const job of ['build-test', 'dependency-audit']) {
    const setup = steps(job).find(s => s.includes('actions/setup-node@'));
    assert.ok(setup, `${job}: setup-node missing`);
    assert.match(setup, /node-version: '20\.\d+\.\d+'/);
  }
});

test('actions are pinned to exact versions and permissions are read-only', () => {
  const t = text();
  for (const m of t.matchAll(/uses:\s*(\S+)/g)) assert.match(m[1], /@v\d+\.\d+\.\d+$/, `${m[1]}: use an exact tag`);
  assert.match(t, /\npermissions:\n  contents: read\n/);
  assert.match(t, /persist-credentials: false/);
});

test('the workflow says where the CSP and data checks go once PRIV-A-18 and PRIV-A-28 exist', () => {
  assert.match(text(), /check:csp/);
  assert.match(text(), /check:data/);
});
