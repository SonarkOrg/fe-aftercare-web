// PRIV-A-47 (EFVP A-47, risk R-48): tests of the npm audit gate. Run with `npm run test:scripts` (node:test, no network).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { evaluate, parseWaivers, run, MAX_DAYS } from './audit-gate.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const fixture = name => JSON.parse(readFileSync(path.join(here, 'fixtures', name), 'utf8'));
const TODAY = '2026-12-02';

const header = '| Advisory | Package | Reason | Granted | Expires | Owner |\n|---|---|---|---|---|---|\n';
const row = (advisory, pkg, granted = '2026-12-01', expires = '2026-12-20', reason = 'Fix planned in the Angular ticket', owner = 'Zzz-Test Owner') =>
  `| ${advisory} | ${pkg} | ${reason} | ${granted} | ${expires} | ${owner} |\n`;
const md = (...rows) => `# Waivers\n\n## Active waivers\n\n${header}${rows.join('')}`;
const waivers = (...rows) => parseWaivers(md(...rows));

test('a high advisory without a waiver fails', () => {
  const r = evaluate(fixture('audit-high.json'), [], TODAY);
  assert.equal(r.failures.length, 1);
  assert.match(r.failures[0], /NOT WAIVED: GHSA-zzzz-0001-high \(HIGH\) in zzz-pkg/);
});

test('a critical advisory without a waiver fails', () => {
  const r = evaluate(fixture('audit-critical.json'), [], TODAY);
  assert.match(r.failures[0], /NOT WAIVED: GHSA-zzzz-0002-crit \(CRITICAL\)/);
});

test('a valid waiver lets the advisory through and says until when', () => {
  const r = evaluate(fixture('audit-high.json'), waivers(row('GHSA-zzzz-0001-high', 'zzz-pkg')), TODAY);
  assert.deepEqual(r.failures, []);
  assert.match(r.notes[0], /waived until 2026-12-20: GHSA-zzzz-0001-high/);
});

test('an expired waiver fails again, and the expiry day itself is still valid', () => {
  const w = waivers(row('GHSA-zzzz-0001-high', 'zzz-pkg', '2026-11-01', '2026-11-30'));
  const r = evaluate(fixture('audit-high.json'), w, TODAY);
  assert.match(r.failures[0], /waiver expired 2026-11-30: GHSA-zzzz-0001-high/);
  assert.deepEqual(evaluate(fixture('audit-high.json'), w, '2026-11-30').failures, []);
});

test('a waiver for another package or another advisory does not cover the finding', () => {
  const other = waivers(row('GHSA-zzzz-0001-high', 'zzz-other'), row('GHSA-zzzz-9999-else', 'zzz-pkg'));
  const r = evaluate(fixture('audit-high.json'), other, TODAY);
  assert.ok(r.failures.some(f => f.startsWith('NOT WAIVED: GHSA-zzzz-0001-high')));
});

test('the same advisory in two packages needs one waiver per package', () => {
  const r = evaluate(fixture('audit-two-packages.json'), waivers(row('GHSA-zzzz-0005-both', 'zzz-a')), TODAY);
  assert.deepEqual(r.failures, ['NOT WAIVED: GHSA-zzzz-0005-both (HIGH) in zzz-b']);
});

test('moderate advisories do not block', () => {
  const r = evaluate(fixture('audit-moderate.json'), [], TODAY);
  assert.deepEqual(r.failures, []);
  assert.match(r.notes[0], /below threshold: GHSA-zzzz-0003-mod \(MODERATE\)/);
});

test('an advisory without any severity counts as high: the gate never lets an unrated finding through', () => {
  const r = evaluate(fixture('audit-unrated.json'), [], TODAY);
  assert.match(r.failures[0], /NOT WAIVED: GHSA-zzzz-0004-none \(UNKNOWN\)/);
});

test('a package that is only affected through another package adds no finding of its own', () => {
  const r = evaluate(fixture('audit-transitive-only.json'), [], TODAY);
  assert.deepEqual(r.failures, []);
});

test('a stale waiver (advisory no longer reported) fails, so waivers cannot rot', () => {
  const r = evaluate(fixture('audit-clean.json'), waivers(row('GHSA-zzzz-0001-high', 'zzz-pkg')), TODAY);
  assert.match(r.failures[0], /stale waiver, remove it: GHSA-zzzz-0001-high in zzz-pkg/);
});

test('run(): exit codes 0 pass, 1 findings, 2 unreadable audit output or malformed waiver file', () => {
  const lines = [];
  const out = { log: m => lines.push(m) };
  const read = name => JSON.stringify(fixture(name));
  const call = (audit, waiverMd) => run({ auditJson: audit, waiverMarkdown: waiverMd, today: TODAY, out });
  assert.equal(call(read('audit-clean.json'), md()), 0);
  assert.equal(call(read('audit-high.json'), md()), 1);
  assert.equal(call(read('audit-high.json'), md(row('GHSA-zzzz-0001-high', 'zzz-pkg'))), 0);
  assert.equal(call(read('audit-error.json'), md()), 2, 'an npm audit error (registry unreachable) must not look like a clean scan');
  assert.equal(call('not json', md()), 2);
  assert.equal(call(read('audit-clean.json'), '# no table'), 2);
  assert.ok(lines.some(l => l.startsWith('audit gate error:')));
});

test('waiver file: at most 30 days from the grant date, never retroactive', () => {
  assert.equal(MAX_DAYS, 30);
  assert.equal(waivers(row('GHSA-a', 'p', '2026-12-01', '2026-12-31')).length, 1);
  assert.throws(() => waivers(row('GHSA-a', 'p', '2026-12-01', '2027-01-01')), /at most 30 days/);
  assert.throws(() => waivers(row('GHSA-a', 'p', '2026-12-05', '2026-12-01')), /expires is before granted/);
});

test('waiver file: reason, owner, package and real ISO dates are required; no duplicates', () => {
  assert.throws(() => waivers(row('GHSA-a', 'p', undefined, undefined, 'short')), /reason is required/);
  assert.throws(() => waivers(row('GHSA-a', 'p', undefined, undefined, undefined, '')), /owner is required/);
  assert.throws(() => waivers(row('GHSA-a', '')), /package is required/);
  assert.throws(() => waivers(row('GHSA-a', 'p', '2026-02-30', '2026-03-01')), /granted is not a date/);
  assert.throws(() => waivers(row('GHSA-a', 'p', '01/12/2026', '2026-12-20')), /granted is not a date/);
  assert.throws(() => waivers(row('GHSA-a', 'p'), row('GHSA-a', 'p')), /duplicate waiver/);
  assert.throws(() => parseWaivers('| a | b |\n'), /section '## Active waivers' not found/);
});

test('waiver file: an empty table is valid (no waivers)', () => {
  assert.deepEqual(waivers(), []);
});

test('the repository waiver file is well formed', () => {
  const text = readFileSync(path.join(here, '..', 'docs', 'security', 'dependency-waivers.md'), 'utf8');
  const list = parseWaivers(text);
  for (const w of list) {
    assert.ok(w.advisory.startsWith('GHSA-'), `${w.advisory}: use the GHSA id exactly as npm audit prints it`);
  }
});

test('the CLI reads an audit file and a waiver file and sets the process exit code', () => {
  const gate = path.join(here, 'audit-gate.mjs');
  const dir = mkdtempSync(path.join(tmpdir(), 'audit-gate-'));
  try {
    const empty = path.join(dir, 'empty.md');
    const waived = path.join(dir, 'waived.md');
    writeFileSync(empty, md());
    writeFileSync(waived, md(row('GHSA-zzzz-0001-high', 'zzz-pkg')));
    const cli = (...args) => spawnSync(process.execPath, [gate, ...args, '--today=2026-12-02'], { encoding: 'utf8' });
    const high = path.join(here, 'fixtures', 'audit-high.json');
    const bad = cli(high, empty);
    assert.equal(bad.status, 1, bad.stdout + bad.stderr);
    assert.match(bad.stdout, /FAIL: NOT WAIVED: GHSA-zzzz-0001-high/);
    assert.equal(cli(high, waived).status, 0);
    assert.equal(cli(path.join(here, 'fixtures', 'audit-clean.json'), empty).status, 0);
    assert.equal(cli(path.join(here, 'fixtures', 'audit-error.json'), empty).status, 2);
    assert.equal(cli(path.join(dir, 'missing.json'), empty).status, 2);
    assert.equal(spawnSync(process.execPath, [gate, 'a', 'b', 'c'], { encoding: 'utf8' }).status, 2);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('waiver reasons that say "no formatDate/formatNumber calls" or call an SSR advisory client-side must be true', () => {
  const text = readFileSync(path.join(here, '..', 'docs', 'security', 'dependency-waivers.md'), 'utf8');
  const fmt = readFileSync(path.join(here, '..', 'src', 'app', 'i18n', 'format.ts'), 'utf8');
  // format.ts really calls Angular's formatDate/formatNumber, so no row may claim the opposite.
  assert.match(fmt, /formatDate\(/);
  assert.doesNotMatch(text, /no formatDate\/formatNumber calls/);
  // The two router advisories are SSR-only (npm audit titles), so their rows must say so.
  for (const id of ['GHSA-ff3f-86qr-9cv3', 'GHSA-62vg-58rm-qff7']) {
    // The waiver table is empty since PRIV-A-47b (Angular 22); a row for one of these ids, if it ever comes back, must still say so.
    const row = text.split('\n').find(l => l.includes(id));
    if (row) {
      assert.match(row, /no SSR/i, id);
    }
  }
});
