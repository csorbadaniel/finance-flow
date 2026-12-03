# FinanceFlow code audit and proposed remediation

## Executive summary

**The architecture is broadly sound, but data-recovery and validation gaps should be resolved before production use. A rewrite is not warranted.**

This was a read-only Code review audit. No application code, dependencies, account settings, or database data were changed. Only this report was created.

### Evidence and limits
- Reviewed application pages, feature components, finance helpers/store, backup functions/hooks, configuration, test coverage, and migration files; searched the source tree for duplicate patterns, loose types, storage handling, and unused elements.
- Ran the existing suite: **129 tests passed across 22 files**.
- Reproduced import, date, CSV, stale-cache, damaged-storage, and lost-update problems with synthetic data in isolated memory—not anyone’s finance records.
- Read the development server’s route-download warnings.
- No deployed-build verification, live database-state inspection, real-account backup round-trip, or performance benchmark was performed. Passing tests do not establish production readiness.

### What should stay
- Device storage remains the main copy; ordinary finance features do not depend on signing in.
- Cloud access is already separated into screen → hooks → server functions → server-only helpers. Keep this structure; do not replace it with Edge Functions.
- Chart calculations are mostly in independently testable finance helpers rather than embedded in rendering code.
- Production starts without sample transactions; demo loading is explicit and lazy. Demo records, downloadable examples, and test fixtures serve different, legitimate purposes—not ghost code.
- No explicit `any` usage was found in application types. The largest handwritten source file is the 346-line store; there is no giant component requiring wholesale replacement.
- Backup lists fetch metadata rather than full payloads, with a ten-item limit matching the retention rule. This is not an unexplained truncation problem.

## Critical fixes

### 1. Damaged saved data can be silently overwritten
**Cost:** People can lose the only recoverable copy of their records without being told anything is wrong.

**Evidence:** `src/lib/finance/store.ts:18–35` returns the empty starting state after JSON/shape failures. The next mutation writes that state over the original storage key. Reproduction confirmed that damaged text survives the initial read but is replaced by a currency change. Storage availability checks also access `window.localStorage` outside the guarded operation.

**Recommendation:** Distinguish a new device from unreadable or invalid data. Preserve the original raw content, show a recovery state, and prevent replacement until recovery/export or an explicit reset is chosen. Handle denied storage access through the same recovery boundary.

**Verification:** Failing tests first for malformed JSON, invalid structure, and denied storage access; prove subsequent actions cannot destroy the raw copy. Preview the recovery and export/reset choices.

### 2. File imports and store mutations bypass the stronger backup checks
**Cost:** A file can appear to import successfully but introduce records that cannot be charted, restored from cloud, or reliably saved.

**Evidence:** `backup.ts:131–162` casts parsed JSON and checks only a few relationships and amounts. A synthetic file with a category cycle, invalid record type/date/currency, and unsupported version was accepted. `selectors.ts:10–17` walks ancestors without cycle protection, so an accepted cycle has no termination condition. `store.ts:100–140,327–343` does not consistently enforce valid dates, finite amounts, and existing category/purse references. The store accepted `Infinity` and an empty date; persistence serialized the amount as `null`.

**Recommendation:** Extract one browser-safe finance schema/checklist, shared by file import, cloud validation, device hydration, and mutation rules. Keep CSV parsing/legacy normalization separate from validation. Add defensive cycle detection to ancestor traversal. Preserve intentionally supported older formats through explicit migrations, not broad casts.

**Verification:** Concrete rejection tests for cycles, duplicate IDs, invalid dates/types/currency, non-finite amounts, missing references, and unsupported versions; valid existing JSON/CSV/cloud backups must still round-trip.

### 3. Two open tabs can overwrite each other’s records
**Cost:** Both tabs report successful saves, yet one record disappears from device storage.

**Evidence:** The store hydrates once, keeps its own in-memory state, and rewrites the whole snapshot on each change; there is no storage-event listener or coordination. Two independent store instances sharing synthetic storage each added a record, but the persisted result contained only one.

**Recommendation:** Add same-device change notification and coordinated writes with stale-revision detection. A listener alone is not enough for simultaneous changes. Keep this offline and independent of accounts; do not introduce cloud sync as the remedy.

**Verification:** Two-page browser test: add/edit in both tabs and verify both results after reload. Cover simultaneous writes and stale edits without silently dropping records.

## Important fixes

### 4. Cloud and account requests have no application-controlled deadline
**Cost:** A stalled request can leave “Backing up…” or sign-in loading states indefinitely, with no clear next action.

**Evidence:** `useCloudBackups.ts:11–49` and `AuthForm.tsx:40–71` await requests without a deadline/cancellation policy. `useAuth.ts:23–34` has no rejection handling for `getSession`; `AccountSection.tsx:18–27` handles returned errors but not thrown failures. This is confirmed missing handling, not a reproduced live outage.

**Recommendation:** Establish one request policy for bounded waiting, cancellation where supported, and recoverable errors. Centralize session initialization with explicit failure handling. For timed-out uploads/deletes, refresh the list before suggesting another attempt: a timeout does not prove the server did nothing. Prevent a late restore response from replacing newer device edits.

**Verification:** Never-resolving and rejected-request tests; loading ends predictably, forms retain input, late restore results are ignored safely, and an ambiguous upload does not encourage duplicate backups.

### 5. Backup-list state is not tied to the current account
**Cost:** After signing out or changing accounts, the screen can show stale backup labels or offer actions that subsequently fail.

**Evidence:** `useCloudBackups.ts:8–13` uses one `['cloud-backups']` key for everyone. Disabling a query does not discard its cached data, as reproduced with the query library. `CloudBackup.tsx:130–170` renders cached parcels without checking sign-in, and account changes do not clear/cancel these queries.

**Recommendation:** Key backup queries by the current account, clear/cancel account-specific state on session changes, and hide stale lists immediately. Do not clear device finance data on sign-out. Consolidate the duplicated session subscriptions while doing this.

**Verification:** Same query client: member A → sign out → member B. Each transition must show only the correct current state; late list responses must not reappear after sign-out.

### 6. Date and number conventions are still inconsistent
**Cost:** Monthly totals can omit a first-day record, and some displays contradict the agreed date and decimal formats.

**Evidence:** `selectors.ts:36–39` parses date-only strings as UTC then compares local months. In `America/Los_Angeles`, `2026-12-01` was incorrectly excluded from December. `DataTransfer.tsx:29–31` independently uses UTC for filenames. `appInfo.ts` still displays `2026/09/03`. `currency.ts` uses English decimal formatting for USD/GBP; the current test explicitly expects `$1,234.50`.

**Recommendation:** Use shared calendar-date helpers for month membership and local export dates; display the existing build date as `2026-09-03` without inventing a new build date. Apply comma-decimal number formatting consistently while retaining each currency’s symbol and precision.

**Verification:** Month-boundary tests in positive/negative time zones; local-midnight filename test; concrete YYYY-MM-DD and comma-decimal expectations. Update the contradictory currency test.

### 7. CSV backup is not a faithful round-trip
**Cost:** Moving data between devices can lose the currency preference and change ordering among records created on the same day.

**Evidence:** `backup.ts:26–90,165–215` omits currency, category icons, and transaction creation timestamps from CSV. Reproduction restored an EUR export with no currency, and original creation times were replaced. Chronological chart sorting uses those times as its tie-breaker.

**Recommendation:** Define a versioned CSV format that preserves these fields, with explicit compatibility for existing files. Use a proven CSV parser rather than expanding the hand-written parser; validate its output with the shared checklist.

**Verification:** Full-data round-trips, legacy CSV imports, and quoted commas/newlines/escaped quotes. Verify same-day chronological order and currency survive a device transfer.

### 8. The tutorial restart is an unfinished flow
**Cost:** People see “Tutorial restarted” and are promised a tour, but nothing starts on Home.

**Evidence:** `OnboardingRestart.tsx` changes a flag and navigates. Source-wide searches show no Home tutorial implementation or other production consumer that starts/completes the tour. Its test checks the flag/navigation, not a tutorial appearing.

**Recommendation:** Remove the misleading control/copy unless a tutorial is explicitly requested. Building a new tour would be a separate feature, not an audit cleanup.

**Verification:** Confirm Settings no longer promises a nonexistent flow; preserve other preferences and sample-data controls.

### 9. Finish the targeted DRY/separation work—not a broad abstraction exercise
**Cost:** Add/edit behavior can diverge, and new rules require changes in several places.

**Evidence:** `QuickAddDialog.tsx` and `RecordEditDialog.tsx` duplicate amount parsing, required selections, six form fields, and error-state handling. The store combines persistence with category/default-purse/reassignment rules. `CategoryTree.tsx` counts records per node; `PurseList.tsx` calculates balances in rendering code; `ChartResult.tsx` coordinates several derived calculations. These are bounded files, not oversized-component emergencies.

**Recommendation:** After the validation fixes, extract pure finance rules/selectors and one shared record form or form hook. Keep save/close/delete orchestration in the relevant screen. Local finance logic must remain available offline; it does not belong in server functions. Retain the existing cloud wrappers/helpers rather than creating another API layer.

**Verification:** Existing add/edit/delete/category/purse behavior and failed-save input retention must remain unchanged; preview one module at a time.

### 10. Three unnecessary page exports impede automatic page downloads
**Cost:** Users can download page code earlier than necessary, particularly chart-related code.

**Evidence:** The development server explicitly warns that `ChartsPage`, `CategoriesPage`, and `PursesPage` exports will not be code-split. Source searches found no external consumers of these exports.

**Recommendation:** Remove only the unused named exports, retaining each registered page. Keep tests on feature components and avoid moving business logic into page files.

**Verification:** Warnings disappear; all three pages and direct navigation still work. Inspect actual output before claiming any byte or loading-time improvement.

### 11. Growing record histories repeatedly scan/render everything
**Cost:** Large histories have no controlled rendering budget; filtering and charts can become less responsive as records accumulate.

**Evidence:** Records and chart record lists render all matches; category/purse lists repeatedly scan transactions; category-path lookup repeatedly searches arrays. `ChartResult.tsx` computes slices even for bars and reaggregates when its line checkbox changes. Daily aggregation allocates a point for every selected day; the date picker allows 1900–2100. Every device save rewrites the complete snapshot.

**Recommendation:** Benchmark representative histories first. Add indexed/memoized selectors, avoid unused chart calculations, and use pagination or virtualization without dropping records from totals. Choose explicit handling for exceptionally wide daily ranges after measurement. Consider a different on-device persistence engine only if measured save costs justify it.

**Verification:** Compare correctness and interaction timings before/after using the same synthetic datasets. Do not impose silent caps or change chart granularity without approval.

## Optional polish and maintenance

### 12. Remove the small remaining unused UI set
Confirmed no importers for `radio-group`, `separator`, `skeleton`, `toggle`, and `tooltip`. Four corresponding direct UI packages are referenced only by those unused files. Remove them only after a fresh reference check. Keep Calendar/Popover/Slider: Charts uses them. Keep migration history and intentional demo/example data.

**Benefit/check:** Less maintenance and dependency surface; run the suite and page smoke checks. Unimported files may already be excluded from downloads, so no guaranteed bundle-size claim.

### 13. Strengthen guardrails around the actual uncovered flows
The 129-test baseline is valuable, but current tests lack damaged-data recovery, cross-tab saves, account-transition cache handling, request deadlines, and full CSV fidelity. `Charts.test.tsx` mocks `ChartResult`, so it does not verify the real checkbox/line/record-list integration. TypeScript is strict, but unused checks and unchecked-index protection are disabled; lint also disables unused-variable checks.

Add regression tests alongside each fix and a small real-chart interaction test. Enable stricter checks incrementally, replace parsing-boundary casts with validated results, and add a documented repeatable test command. Do not invent premium/VIP shapes: no premium feature/model exists; device finance data and account-associated backup metadata already have distinct types.

### 14. Bring maintenance documentation and exceptional screens up to date
`README.md` still describes a paused empty project and template workflow. `roadmap.md` has a malformed joined checklist line and omits the later chronological-record/running-total additions. Normal screens use shared color tokens, but `error-page.ts` hardcodes a light fallback, and some record/error controls bypass the shared Button.

Update documentation to reflect offline finance plus manual backups; harmonize exceptional screens and controls without broad visual changes. Verify fallback recovery still works when the normal app cannot render.

## Security scan summary—not an independent security audit

The available automated results contain no findings: app-MCP scan dated **2026-11-24**, database scan **2026-11-24**, and dependency scan **2026-11-19**. The database and dependency results are marked **out of date**. No recent deep-scan result was returned.

**Run a fresh deep scan from the Security tab before publishing.** This review did not change packages, inspect live permission state, or establish that the app is secure.

## Proposed ordered implementation plan

Approval would authorize **the first block only**, followed by a preview check and a pause for your confirmation. Each block starts with failing regression tests, ends with the relevant tests and preview verification, and leaves the app working.

1. **Protect the only copy:** damaged-data recovery and storage-access errors (item 1).
2. **One finance checklist:** shared validation/cycle protection, then faithful CSV compatibility (items 2 and 7).
3. **Stop stale writes and stalled actions:** same-device coordination, bounded requests, account-scoped backup state (items 3–5); verify each module separately.
4. **Correct calculations and promises:** month/date/number fixes; remove the unfinished tutorial control (items 6 and 8).
5. **Small structural cleanup:** unused page exports/UI, then shared form and pure rules/selectors (items 9, 10, 12). No rewrite or new API layer.
6. **Production checks:** benchmark before optimization, fill integration-test gaps, tighten checks incrementally, update documentation, and obtain fresh security results (items 11, 13, 14).

No implementation begins merely because the audit is complete.