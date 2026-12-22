# Dependency vulnerability waivers (web)

PRIV-A-47, EFVP action A-47 (risk R-48). The CI audit gate (`npm run audit:gate`, `scripts/audit-gate.mjs`) runs
`npm audit --omit=dev --json` and fails the build on every **High or Critical** advisory unless it has an entry below.
`scripts/audit-gate.test.mjs` validates this table: a malformed row fails the build. Same format and rules as the API
repo (`aftercare-api/docs/security/dependency-waivers.md`).

## Rules

- A waiver is a **temporary** risk acceptance, not a fix. Expiry is at most **30 days after the grant date**. When it
  expires the build fails again: fix the dependency, or renew with a fresh reason (a new row, new dates).
- A waiver whose advisory is no longer reported also fails the build ("stale"): delete the row once the dependency is
  fixed, so the list never rots.
- Fix SLA (proposal, the owner confirms): **Critical within 7 days, High within 30 days** of the advisory's publication.
- Columns: `Advisory` is the GHSA id exactly as `npm audit` prints it; `Package` is the npm package name (one row per
  package and advisory); `Reason` says why the risk is acceptable for these days and what the fix plan is (at least 10
  characters, no `|`, no personal data, no health information); dates are `YYYY-MM-DD`; `Owner` is the role or person
  accountable for removing the waiver (today the repository owner as a role; name the person when the first employee or
  contractor takes over).
- Never add a waiver for a vulnerability that is exploitable in the way the product uses the library without the
  privacy officer being told (LRSSS art. 105: the schedule for updating technology products is part of the governance
  policy; the privacy officer does not approve advisories, but must know of an open High/Critical).

## Active waivers

| Advisory | Package | Reason | Granted | Expires | Owner |
|---|---|---|---|---|---|


## Deadline

None. PRIV-A-47b (Angular 17 to 22.3.4, 2026-12-22) removed the cause: `npm audit --omit=dev` reports 0 vulnerabilities, so
all 17 waivers granted on 2026-12-02 were deleted. A new row is only for a new advisory, with a fresh reason and dates.
