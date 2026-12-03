# Audit fixes: three-cluster rollout

## Approval and execution rules

- This plan does not start implementation. Approval explicitly authorizes **Cluster 1 only**.
- Before each later cluster, confirm its scope and wait for explicit authorization. After completing a cluster, pause for “Proceed”; do not advance automatically.
- Each cluster follows: confirm plan → implement → summarize → impact zone and testing.
- Start each fix with a failing regression test. Fix the source, never weaken, skip, or delete tests to obtain a passing result. If an existing expectation conflicts with a requested behavior change, flag that conflict before proceeding.
- Run affected tests during implementation and the full suite before completing each cluster. Verify affected real-user flows in the preview, including signed-in cloud operations when applicable.
- Preserve optional accounts, on-device finance data, manual cloud snapshots, existing ownership protections, and optional demo data. No rewrite or new premium model.

## Cluster 1 — Data and logic: proposed scope

1. **Protect device data and coordinate writes** — distinguish empty, corrupted, and unavailable storage; preserve damaged raw data; reject unsafe replacement; synchronize tabs and detect or coordinate conflicting writes so a successful save cannot silently erase another save. Add only the recovery controls required to make these protections usable. (Audit 1, 3.)
2. **Unify finance validation** — share a browser-safe schema across device loading, import, mutations, and cloud snapshots; separate legacy conversion from validation; reject invalid dates, amounts, references, and category cycles; guard category traversal defensively. (Audit 2, 13.)
3. **Make CSV transfers faithful** — use a maintained CSV parser, introduce versioned exports preserving currency, icons, and timestamps, and retain documented legacy compatibility through shared validation. Verify JSON and CSV round-trips. (Audit 7.)
4. **Consolidate data rules and account-aware access** — extract pure finance mutation rules and reusable selectors without changing valid existing behavior; retain the existing cloud function/helper boundary rather than inventing another API layer. Scope backup queries to the current account, cancel or discard stale account results, and never clear device records on sign-out. (Audit 5, data portion of 9.)
5. **Correct date and numeric rules; tighten types** — use calendar-date logic for monthly totals and local export filenames, retain YYYY-MM-DD displays and comma decimals, remove unchecked parsing casts, and strengthen type checks incrementally. Keep finance snapshots distinct from backup metadata; there is no premium data model to add. (Audit 6, type portion of 13.)

### Impact zone and verification

- **Home, Records, Categories, Purses, Charts:** valid CRUD behavior, monthly totals, reassignment/default-purse rules, invalid-input rejection, corruption recovery, and concurrent-tab saves.
- **Settings:** JSON/CSV import/export, demo preservation, currency display, account transitions, and backup upload/list/restore/delete.
- **Tests:** add concrete regressions for each confirmed defect; run focused tests, then the full suite. Verify cross-tab saves and file round-trips in the preview; verify cloud operations with a real authenticated session and confirm restored records read back through the UI.
- Finish with a specific change summary, affected pages, test results, any unresolved blockers, and an approval pause.

## Cluster 2 — Component structure: held until instructed

- Share add/edit record fields and form logic while preserving submission, close, and delete behavior.
- Move category counts and purse balances out of views using Cluster 1 selectors; split files only where responsibilities warrant it.
- Remove unused page exports and recheck unused UI pieces/packages before removal. Keep intentional demo fixtures, examples, and migrations.
- Remove the misleading tutorial-restart control; do not build an unrequested tutorial.
- Verify add/edit/delete flows, navigation, and Settings; run affected tests and the full suite. (Audit 8, UI portion of 9, 10, 12.)

## Cluster 3 — UX and performance: held until instructed

- Centralize request deadlines and recoverable errors for cloud/auth; handle rejected session and sign-out operations. Refresh after ambiguous mutations and prevent late restores from replacing newer edits.
- Benchmark large histories before optimizing; reduce redundant calculations and use pagination or virtualization only where measurements support it, without truncating totals. Obtain separate approval for any new date-range limit or persistence change.
- Verify loading/error states, accessibility, and mobile/desktop layouts; align fallback appearance without a redesign.
- Add real-chart integration coverage and update stale documentation and the roadmap.
- Run focused tests, the full suite, and preview checks for failures, retries, chart controls, and measured large-history flows. (Audit 4, 11, remaining 13, 14.)

## Final audit reconciliation

- After all three clusters, check **every finding 1–14** against the original archived audit, recording completed fixes, verification evidence, and anything unresolved with its blocker.
- Summarize the platform's security scan results, not an independent security review. If no recent deep scan is available, request a fresh scan from the Security tab; never describe the app as secure solely because tests or older scans pass.
- Report remaining risks honestly; do not claim deployed verification or measured improvements without evidence.

## Technical approach

- Keep TanStack Start routing, authenticated server functions, RLS-scoped cloud access, and local-first storage boundaries.
- Read current implementations and runtime guidance before changing server-side code. Record structural decisions in AGENTS.md and track cluster completion in roadmap.md during authorized implementation.
- Changes are confined to the approved cluster; each leaves the app working before the next begins.