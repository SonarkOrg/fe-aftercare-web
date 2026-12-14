#!/usr/bin/env node
// PRIV-A-47 (EFVP A-47, risk R-48): CI gate on `npm audit`. No dependencies, Node 18+.
//
//   node scripts/audit-gate.mjs [audit.json] [waivers.md] [--today=YYYY-MM-DD]
//
// With no audit file it runs `npm audit --omit=dev --json` itself (only what ships to browsers counts).
// It fails (exit 1) on every High or Critical advisory that has no active waiver in docs/security/dependency-waivers.md,
// on an expired waiver that still covers a finding, and on a stale waiver (advisory no longer reported).
// An advisory with no severity is treated as blocking. Exit 2 = the audit output or the waiver file is unreadable,
// so a registry outage can never look like a clean scan. The API repo has the same rules (support/DependencyGate.java).
import { readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const MAX_DAYS = 30;
const MIN_REASON = 10;
const SECTION = '## Active waivers';
const DAY_MS = 86_400_000;

/** Strict ISO calendar date to a UTC day number; null when the text is not a real date (2026-02-30 is not). */
function dayNumber(text) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(text)) return null;
  const t = Date.parse(`${text}T00:00:00Z`);
  if (Number.isNaN(t) || new Date(t).toISOString().slice(0, 10) !== text) return null;
  return t / DAY_MS;
}

function cells(line) {
  let s = line.trim();
  if (s.startsWith('|')) s = s.slice(1);
  if (s.endsWith('|')) s = s.slice(0, -1);
  return s.split('|').map(c => c.trim());
}

/** @returns {{advisory:string,pkg:string,reason:string,granted:string,expires:string,owner:string}[]} @throws Error listing every malformed row */
export function parseWaivers(markdown) {
  const lines = markdown.split(/\r?\n/);
  const start = lines.findIndex(l => l.trim().toLowerCase() === SECTION.toLowerCase());
  if (start < 0) throw new Error(`section '${SECTION}' not found`);
  const problems = [];
  const waivers = [];
  const seen = new Set();
  let sawHeader = false;
  for (let i = start + 1; i < lines.length; i++) {
    const line = lines[i].trim();
    if (line.startsWith('#')) break;
    if (!line.startsWith('|')) continue;
    const c = cells(line);
    if (c.every(x => /^:?-{3,}:?$/.test(x))) continue;
    if (!sawHeader) { sawHeader = true; continue; }
    const n = i + 1;
    if (c.length !== 6) { problems.push(`line ${n}: expected 6 columns, found ${c.length}`); continue; }
    const [advisory, pkg, reason, granted, expires, owner] = c;
    const before = problems.length;
    if (!advisory) problems.push(`line ${n}: advisory is required`);
    if (!pkg) problems.push(`line ${n}: package is required`);
    if (reason.length < MIN_REASON) problems.push(`line ${n}: reason is required (at least ${MIN_REASON} characters)`);
    if (!owner) problems.push(`line ${n}: owner is required`);
    const g = dayNumber(granted);
    const e = dayNumber(expires);
    if (g === null) problems.push(`line ${n}: granted is not a date (YYYY-MM-DD): '${granted}'`);
    if (e === null) problems.push(`line ${n}: expires is not a date (YYYY-MM-DD): '${expires}'`);
    if (g !== null && e !== null) {
      if (e < g) problems.push(`line ${n}: expires is before granted`);
      else if (e - g > MAX_DAYS) problems.push(`line ${n}: a waiver lasts at most ${MAX_DAYS} days from the grant date`);
    }
    if (problems.length === before) {
      const key = `${advisory}|${pkg}`;
      if (seen.has(key)) problems.push(`line ${n}: duplicate waiver for ${advisory} in ${pkg}`);
      else { seen.add(key); waivers.push({ advisory, pkg, reason, granted, expires, owner }); }
    }
  }
  if (!sawHeader) problems.push(`table header row not found under '${SECTION}'`);
  if (problems.length) throw new Error(problems.join('; '));
  return waivers;
}

const BLOCKING = new Set(['CRITICAL', 'HIGH', 'UNKNOWN']);

/** One finding per (package, advisory). `via` entries that are plain strings only name the package that is affected through another one. */
function findings(audit) {
  const found = new Map();
  for (const [name, vuln] of Object.entries(audit.vulnerabilities ?? {})) {
    for (const via of vuln.via ?? []) {
      if (typeof via !== 'object' || via === null) continue;
      const pkg = via.name ?? name;
      const id = String(via.url ?? '').split('/').pop() || `npm:${via.source ?? '?'}`;
      const severity = String(via.severity ?? vuln.severity ?? 'unknown').toUpperCase();
      found.set(`${pkg}|${id}`, { id, pkg, severity, range: via.range ?? '?' });
    }
  }
  return [...found.values()];
}

/** @param {object} audit parsed `npm audit --json` @param waivers from parseWaivers @param {string} today YYYY-MM-DD */
export function evaluate(audit, waivers, today) {
  const failures = [];
  const notes = [];
  const used = new Set();
  const now = dayNumber(today);
  for (const f of findings(audit)) {
    const label = `${f.id} (${f.severity}) in ${f.pkg}`;
    if (!BLOCKING.has(f.severity)) { notes.push(`below threshold: ${label}`); continue; }
    const w = waivers.find(x => x.pkg === f.pkg && x.advisory === f.id);
    if (!w) failures.push(`NOT WAIVED: ${label}`);
    else {
      used.add(w);
      if (now > dayNumber(w.expires)) failures.push(`waiver expired ${w.expires}: ${label} (owner ${w.owner})`);
      else notes.push(`waived until ${w.expires}: ${label} (owner ${w.owner})`);
    }
  }
  for (const w of waivers) {
    if (!used.has(w)) failures.push(`stale waiver, remove it: ${w.advisory} in ${w.pkg} is no longer reported`);
  }
  return { failures, notes, passed: failures.length === 0 };
}

/** Prints the report and returns the exit code (0 pass, 1 findings, 2 unreadable input). */
export function run({ auditJson, waiverMarkdown, today, out = console }) {
  try {
    const audit = JSON.parse(auditJson);
    if (audit.error) throw new Error(`npm audit failed: ${audit.error.summary ?? audit.error.code ?? 'unknown error'}`);
    if (typeof audit.vulnerabilities !== 'object' || audit.vulnerabilities === null) throw new Error('not an npm audit report (no "vulnerabilities")');
    const report = evaluate(audit, parseWaivers(waiverMarkdown), today);
    report.notes.forEach(n => out.log(`note: ${n}`));
    report.failures.forEach(f => out.log(`FAIL: ${f}`));
    out.log(report.passed ? 'audit gate: pass' : `audit gate: ${report.failures.length} problem(s)`);
    return report.passed ? 0 : 1;
  } catch (e) {
    out.log(`audit gate error: ${e.message}`);
    return 2;
  }
}

function main(argv) {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
  const flags = argv.filter(a => a.startsWith('--'));
  const args = argv.filter(a => !a.startsWith('--'));
  if (args.length > 2 || flags.some(f => !f.startsWith('--today='))) {
    console.error('usage: audit-gate.mjs [audit.json] [waivers.md] [--today=YYYY-MM-DD]');
    return 2;
  }
  const todayFlag = flags.find(f => f.startsWith('--today='))?.slice(8);
  const today = todayFlag ?? new Date().toISOString().slice(0, 10);
  try {
    let auditJson;
    if (args[0]) auditJson = readFileSync(args[0], 'utf8');
    else {
      // npm audit exits 1 when it finds something: only its output matters. No shell, so nothing to quote.
      const r = spawnSync('npm', ['audit', '--omit=dev', '--json'], { cwd: root, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
      if (r.error) throw r.error;
      auditJson = r.stdout;
    }
    const waiverMarkdown = readFileSync(args[1] ?? path.join(root, 'docs/security/dependency-waivers.md'), 'utf8');
    return run({ auditJson, waiverMarkdown, today });
  } catch (e) {
    console.log(`audit gate error: ${e.message}`);
    return 2;
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exitCode = main(process.argv.slice(2));
}
