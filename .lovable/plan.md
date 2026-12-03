# FinanceFlow: code audit and proposed fixes

## Assessment

**The architecture is broadly sound; a rewrite is not warranted. Data recovery and validation need attention before production use.**

This was a read-only **Code review** audit. No application code, dependencies, accounts, or database data were changed. Only this report was written.

**Evidence:** Reviewed application pages, feature components, finance/store and backup layers, configuration, migration files, and tests; searched the source tree for risky and duplicate patterns. **129 tests passed across 22 files.** Synthetic reproductions confirmed the storage, import, date, CSV, and cache findings below. Development logs confirmed page-download warnings.

**Limits:** No deployed-build check, live database-state inspection, real-account backup round-trip, or performance benchmark. Passing tests alone do not prove production readiness.

### Keep these architectural strengths
- Device storage remains the main copy; ordinary finance features remain available without an account.
- Cloud access is separated into screens → hooks → server functions → server-only helpers. Keep this structure; no additional Edge Functions or API layer is needed.
- Chart calculations mostly live in independently testable finance helpers.
- Production starts without sample transactions; demo loading is explicit and lazy. Demo records, example downloads, and test fixtures are intentional, not ghost code.
- No explicit `any` usage was found in application types. The largest handwritten source file is the 346-line store, not a giant screen requiring replacement.
- Cloud lists fetch metadata, not full payloads; their ten-item limit matches the retention rule rather than silently cutting off an unrestricted history.

## Critical fixes

### 1. Damaged device data can be silently overwritten
**Cost:** People can lose the only recoverable copy of their records without a warning.

**Evidence:** `src/lib/finance/store.ts:18–35` returns the empty starting state on JSON/shape failure. A synthetic reproduction confirmed that damaged raw text survives the first read but is overwritten by the next currency change. Storage availability checks also access `localStorage` outside the guarded operation.

**Fix:** Distinguish new-device, damaged-data, and denied-storage states. Preserve the raw copy and prevent replacement until recovery/export or an explicit reset is chosen. Show actionable recovery options.

**Check:** Failing tests for malformed JSON, invalid structure, and denied storage; prove later actions cannot destroy the raw copy. Preview recovery/export/reset.

### 2. File imports and mutations bypass the stronger backup checks
**Cost:** An import can report success while introducing records that break charts or cannot subsequently be backed up.

**Evidence:** `backup.ts:131–162` casts JSON and validates only a few relationships/amounts. A synthetic file containing a category cycle, invalid type/date/currency, and unsupported version was accepted. `selectors.ts:10–17` has no cycle guard, so ancestor traversal cannot terminate on that cycle. `store.ts:100–140,327–343` inconsistently checks finite amounts, dates, and references: it accepted `Infinity` plus an empty date, and the amount persisted as `null`.

**Fix:** Extract one browser-safe finance schema/checklist for import, cloud validation, hydration, and mutation rules. Keep parsing and explicit legacy migrations separate. Add defensive cycle detection. Local finance validation must not require a server connection.

**Check:** Reject cycles, duplicate IDs, invalid dates/types/currency, non-finite amounts, missing references, and unsupported versions; retain valid existing backup compatibility.

### 3. Two tabs can overwrite each other’s records
**Cost:** Both saves report success, but one record disappears.

**Evidence:** The store hydrates once, retains its own state, and replaces the whole snapshot on each write. No storage-event listener or write coordination exists. Two independent store instances sharing synthetic storage added two records; only one persisted.

**Fix:** Add same-device change notification and coordinated writes with stale-revision detection. A listener alone does not solve simultaneous edits. Keep this offline; cloud sync is not the remedy.

**Check:** Two-page browser tests for interleaved and simultaneous adds/edits, then reload and confirm no records disappeared.

## Important fixes

### 4. Stalled requests have no application-controlled deadline
**Cost:** “Backing up…” or sign-in loading can remain pending without a clear next action.

**Evidence:** `useCloudBackups.ts:11–49` and `AuthForm.tsx:40–71` await requests without deadline/cancellation handling. `useAuth.ts:23–34` lacks rejection handling for `getSession`; `AccountSection.tsx:18–27` handles returned errors but not thrown failures. This confirms missing handling, not a reproduced live outage.

**Fix:** Centralize bounded waiting and recoverable errors, with cancellation where supported. After ambiguous upload/delete timeouts, refresh the list before suggesting retry. Prevent a late restore from overwriting newer device edits.

**Check:** Never-resolving/rejected-request tests; loading ends, input survives, late restores are ignored, and uncertain uploads do not encourage duplicates.

### 5. Backup-list state is not tied to the current account
**Cost:** Signing out or switching accounts can leave stale backup labels or actions on screen.

**Evidence:** `useCloudBackups.ts:8–13` uses one `['cloud-backups']` key. A query-library reproduction confirmed disabled queries retain cached data. `CloudBackup.tsx:130–170` renders that data without checking sign-in; account transitions do not clear/cancel it.

**Fix:** Key queries by account, clear/cancel account-specific state on session changes, and immediately hide stale lists. Consolidate duplicated session subscriptions. Never clear device finance data on sign-out.

**Check:** Member A → signed out → member B using the same query client, including delayed responses. This is a confirmed stale-screen issue, not an independent security assessment.

### 6. Date and decimal conventions remain inconsistent
**Cost:** Monthly totals can omit first-day records, and displays contradict the agreed formats.

**Evidence:** `selectors.ts:36–39` parses date-only values as UTC before comparing local months. In `America/Los_Angeles`, `2026-12-01` was incorrectly excluded from December. `DataTransfer.tsx:29–31` independently uses UTC for filenames. `appInfo.ts` still shows `2026/09/03`. USD/GBP use English decimal formatting; a current test explicitly expects `$1,234.50`.

**Fix:** Use shared calendar-date helpers; display the existing build date as `2026-09-03`, not an invented new date. Use comma decimals consistently while preserving currency symbol/precision.

**Check:** Positive/negative-time-zone month boundaries, local-midnight filenames, and concrete YYYY-MM-DD/comma-decimal expectations; replace the contradictory test.

### 7. CSV backups lose information
**Cost:** Device transfers can lose currency and change same-day chronological order.

**Evidence:** `backup.ts:26–90,165–215` omits currency, category icons, and original creation timestamps. Reproduction restored EUR CSV with no currency and replaced creation times; chart sorting uses those timestamps as a tie-breaker.

**Fix:** Introduce a versioned, faithful CSV format with legacy compatibility. Prefer a proven CSV parser over expanding the hand-written parser; validate output with the shared checklist.

**Check:** Full-data round-trips, legacy imports, quoted commas/newlines/escaped quotes, and preserved same-day order/currency.

### 8. Tutorial restart is an unfinished flow
**Cost:** “Tutorial restarted” promises something Home never displays.

**Evidence:** `OnboardingRestart.tsx` changes a flag and navigates. Source-wide searches found no tutorial implementation or production consumer that starts/completes a tour. Its test checks the flag/navigation, not a tour appearing.

**Fix:** Remove misleading controls/copy unless a tutorial is explicitly requested; a new tour is a separate feature, not cleanup.

**Check:** Settings no longer promises a nonexistent flow; other preferences and optional demo loading remain intact.

### 9. Finish targeted DRY/separation work
**Cost:** Add/edit behavior can diverge, and new rules require edits in several places.

**Evidence:** `QuickAddDialog.tsx` and `RecordEditDialog.tsx` duplicate amount parsing, required selections, six form fields, and error state. The store mixes persistence with category/default-purse/reassignment rules. CategoryTree counts records and PurseList calculates balances during rendering.

**Fix:** After validation, extract pure finance rules/selectors and a shared record form or form hook. Keep save/close/delete orchestration in screens. Retain existing cloud wrappers/helpers; don't move ordinary finance logic online or create another data-access layer.

**Check:** Existing add/edit/delete/category/purse behavior and failed-save input retention remain unchanged; preview one module at a time.

### 10. Three unused page exports impede automatic page downloads
**Cost:** Page code can be downloaded earlier than necessary, particularly chart-related code.

**Evidence:** Development logs explicitly warn that `ChartsPage`, `CategoriesPage`, and `PursesPage` exports will not be code-split. Searches found no external consumers.

**Fix/check:** Remove only unused named exports, preserving registered pages. Confirm warnings disappear and direct navigation works. Inspect output before claiming a byte/time improvement.

### 11. Large histories have no controlled rendering budget
**Cost:** Responsiveness can degrade as records accumulate; the magnitude is not benchmarked yet.

**Evidence:** Records/chart lists render all matches; category/purse rendering repeatedly scans transactions; category paths repeatedly search arrays. ChartResult computes slices even for bars and reaggregates on checkbox changes. Daily aggregation allocates every selected day; the picker allows 1900–2100. Each save rewrites the complete snapshot.

**Fix/check:** Benchmark representative histories first, then index/memoize selectors, skip unused calculations, and paginate/virtualize lists without dropping records from totals. Agree handling for extreme date ranges after measurement. Change on-device persistence technology only if measurements justify it.

## Optional polish and maintenance

### 12. Remove the small remaining unused UI set
No importers were found for `radio-group`, `separator`, `skeleton`, `toggle`, and `tooltip`. Four corresponding direct UI packages are referenced only by those files. Recheck references before deletion. Keep Calendar/Popover/Slider, migration history, and intentional demo/example data.

**Benefit/check:** Less maintenance and dependency surface; run tests and page smoke checks. Unimported files may already be excluded from downloads, so no guaranteed bundle reduction.

### 13. Strengthen checks around uncovered flows
The suite lacks damaged-data recovery, cross-tab saves, account-transition cache tests, request deadlines, and full CSV fidelity. `Charts.test.tsx` mocks ChartResult, so real line-checkbox/record-list integration is not covered. TypeScript is strict, but unused/index-protection checks are disabled; lint disables unused-variable checks too.

Add regression tests with each fix and a real-chart interaction test; tighten checks incrementally and document a repeatable test command. Replace parsing-boundary casts with validated results. No premium/VIP model exists—don't invent one. Device finance and account-associated backup metadata already have distinct types.

### 14. Update documentation and exceptional screens
README still describes a paused empty template. Roadmap has a joined checklist line and omits the later chronological-record/running-total additions. Normal screens use color tokens, but `error-page.ts` hardcodes a light fallback; some record/error controls bypass the shared Button.

Update documentation and harmonize exceptional controls without broad redesign. Verify fallback recovery still works when the normal app cannot render.

## Security scan summary

This summarizes existing scans, not a separate security review. Available scans report no findings: app-MCP **2026-11-24**, database **2026-11-24**, dependencies **2026-11-19**. Database and dependency results are marked **out of date**; no recent deep-scan result was returned.

**Run a fresh deep scan from the Security tab before publishing.** This audit neither changed packages nor established that the app is secure or verified live permission state.

## Ordered implementation proposal

Approval authorizes **the first block only**, followed by preview verification and a pause for your confirmation. Every module starts with failing regression tests and leaves the app working.

1. **Protect the only copy:** recovery/storage errors (1).
2. **One finance checklist:** shared validation/cycle guard, then faithful CSV compatibility (2, 7).
3. **Stop stale writes/stalled actions:** same-device coordination, bounded requests, account-scoped backup state (3–5); verify/pause after each module.
4. **Correct calculations/promises:** date/number fixes; remove unfinished tutorial control (6, 8).
5. **Small structural cleanup:** unused exports/UI first, then shared form and pure rules/selectors (9, 10, 12). No rewrite.
6. **Production checks:** measure before optimizing, fill integration-test gaps, tighten checks incrementally, update docs, obtain fresh security results (11, 13, 14).

No implementation begins merely because the audit is complete.
