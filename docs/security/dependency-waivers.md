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
| GHSA-58c5-g7wp-6w37 | @angular/common | Exposure not proven absent: staff API uses bearer tokens, no XSRF cookie, but this is not tested. Fix: Angular upgrade ticket PRIV-A-47b. | 2026-12-02 | 2026-12-31 | Product owner (repository owner) |
| GHSA-48r7-hpm6-gfxm | @angular/common | Exposed but low risk: formatDate is called only in src/app/i18n/format.ts, always with a fixed pattern from DATE_PATTERNS (typed preset, no user input reaches the pattern; grep 2026-12-02). Fix: Angular upgrade ticket PRIV-A-47b. | 2026-12-02 | 2026-12-31 | Product owner (repository owner) |
| GHSA-39pv-4j6c-2g6v | @angular/common | Not used: no SSR, hydration or HttpTransferCache in this app (grep of src 2026-12-02). Fix: Angular upgrade ticket PRIV-A-47b. | 2026-12-02 | 2026-12-31 | Product owner (repository owner) |
| GHSA-p3vc-36g9-x9gr | @angular/common | Exposed but low risk: formatNumber is called only in src/app/i18n/format.ts and i18n.service.ts, always with literal digitsInfo strings such as 1.0-2 (grep 2026-12-02), no user input reaches digitsInfo. Fix: Angular upgrade ticket PRIV-A-47b. | 2026-12-02 | 2026-12-31 | Product owner (repository owner) |
| GHSA-q6f4-qqrg-jv6x | @angular/common | Exposure not assessed; HTTP caching and SSR options are not configured by this app. Fix: Angular upgrade ticket PRIV-A-47b. | 2026-12-02 | 2026-12-31 | Product owner (repository owner) |
| GHSA-jhpw-976m-542j | @angular/common | Not used: no SSR, hydration or HttpTransferCache in this app (grep of src 2026-12-02). Fix: Angular upgrade ticket PRIV-A-47b. | 2026-12-02 | 2026-12-31 | Product owner (repository owner) |
| GHSA-g93w-mfhg-p222 | @angular/compiler | Not used: in-house i18n, no Angular i18n attributes in templates (grep 2026-12-02). Fix: Angular upgrade ticket PRIV-A-47b. | 2026-12-02 | 2026-12-31 | Product owner (repository owner) |
| GHSA-jrmj-c5cx-3cw6 | @angular/compiler | Exposure not proven absent: no innerHTML or bypassSecurityTrust in src, and 4 templates hold static inline SVG only. Fix: Angular upgrade ticket PRIV-A-47b. | 2026-12-02 | 2026-12-31 | Product owner (repository owner) |
| GHSA-v4hv-rgfq-gp49 | @angular/compiler | Exposure not proven absent: no innerHTML or bypassSecurityTrust in src, and 4 templates hold static inline SVG only. Fix: Angular upgrade ticket PRIV-A-47b. | 2026-12-02 | 2026-12-31 | Product owner (repository owner) |
| GHSA-jj27-h5hq-8x99 | @angular/compiler | Not used: in-house i18n, no Angular i18n attributes in templates (grep 2026-12-02). Fix: Angular upgrade ticket PRIV-A-47b. | 2026-12-02 | 2026-12-31 | Product owner (repository owner) |
| GHSA-prjf-86w9-mfqv | @angular/core | Not used: in-house i18n, no Angular i18n attributes in templates (grep 2026-12-02). Fix: Angular upgrade ticket PRIV-A-47b. | 2026-12-02 | 2026-12-31 | Product owner (repository owner) |
| GHSA-g93w-mfhg-p222 | @angular/core | Not used: in-house i18n, no Angular i18n attributes in templates (grep 2026-12-02). Fix: Angular upgrade ticket PRIV-A-47b. | 2026-12-02 | 2026-12-31 | Product owner (repository owner) |
| GHSA-jrmj-c5cx-3cw6 | @angular/core | Exposure not proven absent: no innerHTML or bypassSecurityTrust in src, and 4 templates hold static inline SVG only. Fix: Angular upgrade ticket PRIV-A-47b. | 2026-12-02 | 2026-12-31 | Product owner (repository owner) |
| GHSA-rgjc-h3x7-9mwg | @angular/core | Not used: no SSR, hydration or HttpTransferCache in this app (grep of src 2026-12-02). Fix: Angular upgrade ticket PRIV-A-47b. | 2026-12-02 | 2026-12-31 | Product owner (repository owner) |
| GHSA-jj27-h5hq-8x99 | @angular/core | Not used: in-house i18n, no Angular i18n attributes in templates (grep 2026-12-02). Fix: Angular upgrade ticket PRIV-A-47b. | 2026-12-02 | 2026-12-31 | Product owner (repository owner) |
| GHSA-ff3f-86qr-9cv3 | @angular/router | Not used: SSR-only advisory and this app has no SSR (@angular/ssr absent, grep of src and package.json 2026-12-02). Fix: Angular upgrade ticket PRIV-A-47b. | 2026-12-02 | 2026-12-31 | Product owner (repository owner) |
| GHSA-62vg-58rm-qff7 | @angular/router | Not used: SSR-only advisory and this app has no SSR (@angular/ssr absent, grep of src and package.json 2026-12-02). Fix: Angular upgrade ticket PRIV-A-47b. | 2026-12-02 | 2026-12-31 | Product owner (repository owner) |


## Deadline

All 17 waivers expire on **2026-12-31**. The web CI job turns red on 2027-01-01 unless PRIV-A-47b ships first or every row
is renewed with a fresh reason (new row, new dates). Plan the Angular upgrade (or the renewal review) before 2026-12-24.
