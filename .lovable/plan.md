# FinanceFlow: read-only code audit

## Assessment

**The architecture is broadly sound; a rewrite is not warranted. Data recovery and validation need attention before production use.** No application code, dependencies, accounts, or database data were changed. Only this report was written, using the **Code review** skill.

**Verified:** Application pages, feature components, finance/store and backup layers, configuration, migration files, source-wide risk/reference searches, and test coverage. **129 tests passed across 22 files.** Synthetic reproductions confirmed storage, import, date, CSV, and cache problems. Development logs confirmed page-download warnings.

**Not verified:** Deployed build, live database state, real-account backup round-trip, or measured performance. Passing tests alone do not prove production readiness.

### Keep these strengths
- Device storage is the main copy; ordinary finance features remain available without an account.
- Cloud access is separated into screens → hooks → server functions → server-only helpers. Keep this structure; no additional Edge Functions/API layer is needed.
- Chart calculations mostly live in independently testable helpers.
- Production starts without sample transactions; demo loading is explicit/lazy. Demo records, example downloads, and test fixtures are intentional, not ghost code.
- No explicit `any` usage was found in application types. The largest handwritten source file is the 346-line store, not a giant screen requiring replacement.
- Cloud lists fetch metadata rather than full payloads; their ten-item limit matches retention, not an unexplained truncation.

## Critical fixes

### 1. Damaged device data can be silently overwritten
**Cost:** Loss of the only recoverable copy without warning.

**Evidence:** `src/lib/finance/store.ts:18–35` returns the empty starting state after JSON/shape failures. Reproduction confirmed damaged text survives the first read but is overwritten by a currency change. Storage availability checks also access `localStorage` outside the guarded operation.

**Fix:** Distinguish new-device, damaged-data, and denied-storage states; preserve raw content and block replacement until recovery/export or an explicit reset. **Verify:** Malformed JSON/structure and denied-storage tests; later actions must not destroy the raw copy. Preview recovery choices.

### 2. File imports and mutations bypass stronger backup checks
**Cost:** A successful-looking import can introduce data that breaks charts or cannot subsequently be backed up.

**Evidence:** `backup.ts:131–162` casts JSON and checks limited relationships/amounts. A synthetic category cycle plus invalid type/date/currency/version was accepted. `selectors.ts:10–17` has no cycle guard, so ancestor traversal cannot terminate on that cycle. `store.ts:100–140,327–343` accepted `Infinity` and an empty date; persistence converted the amount to `null`.

**Fix:** One browser-safe finance schema/checklist for import, cloud validation, hydration, and mutation rules. Separate parsing/legacy migrations; add defensive cycle detection. **Verify:** Reject invalid dates/types/currency, non-finite amounts, duplicate IDs, cycles, missing references, and unsupported versions; preserve valid existing backups. Local validation must remain offline.

### 3. Two tabs can overwrite each other’s records
**Cost:** Both saves report success, but one record disappears.

**Evidence:** The store hydrates once, keeps its own state, and replaces the complete snapshot on every write. There is no storage-event listener/write coordination. Two independent store instances sharing synthetic storage added two records; only one persisted.

**Fix:** Same-device notification plus coordinated writes/stale-revision detection; notification alone is insufficient for simultaneous edits. **Verify:** Two-page interleaved/simultaneous adds and edits, followed by reload. Keep the remedy offline—not cloud sync.

## Important fixes

### 4. Stalled requests have no application-controlled deadline
**Cost:** Backup/sign-in loading can remain pending with no clear next action.

**Evidence:** `useCloudBackups.ts:11–49` and `AuthForm.tsx:40–71` await requests without deadline/cancellation handling. `useAuth.ts:23–34` lacks `getSession` rejection handling; `AccountSection.tsx:18–27` handles returned errors, not thrown failures. Missing handling is confirmed; a live outage was not reproduced.

**Fix:** Centralize bounded waiting and recoverable errors, cancellation where supported. Refresh after ambiguous upload/delete timeouts before suggesting retry; prevent late restores overwriting newer edits. **Verify:** Never-resolving/rejected requests, retained input, safely ignored late responses, and no duplicate-backup encouragement.

### 5. Backup-list state is not tied to the current account
**Cost:** Sign-out/account switching can leave stale labels and failing actions on screen.

**Evidence:** `useCloudBackups.ts:8–13` uses one `['cloud-backups']` key. A query-library reproduction confirmed disabled queries retain cached data. `CloudBackup.tsx:130–170` renders it without checking sign-in; account transitions do not clear/cancel it.

**Fix:** Account-scoped keys, cancellation/clearing on session changes, immediate stale-list hiding, and centralized session subscriptions. Never clear device finance data on sign-out. **Verify:** Member A → signed out → member B on the same query client, including delayed responses. This is a stale-screen finding, not an independent security assessment.

### 6. Date and decimal conventions remain inconsistent
**Cost:** Monthly totals can omit first-day records; displays contradict agreed formats.

**Evidence:** `selectors.ts:36–39` parses date-only values as UTC before comparing local months: `2026-12-01` was excluded from December in `America/Los_Angeles`. `DataTransfer.tsx:29–31` uses UTC filenames. `appInfo.ts` shows `2026/09/03`. USD/GBP use English decimals; a test expects `$1,234.50`.

**Fix:** Shared calendar-date helpers, local filenames, existing build date displayed as `2026-09-03`, comma decimals while retaining currency symbol/precision. **Verify:** Positive/negative time-zone boundaries, local midnight, and concrete format expectations; replace the contradictory test.

### 7. CSV backups lose information
**Cost:** Transfers can lose currency and change same-day chronological order.

**Evidence:** `backup.ts:26–90,165–215` omits currency, category icons, and original creation timestamps. Reproduction restored EUR CSV without currency and replaced timestamps used by chart sorting.

**Fix:** Versioned faithful CSV with explicit legacy compatibility; use a proven parser instead of expanding the handwritten one, then shared validation. **Verify:** Full-data/legacy round-trips, quoted commas/newlines/escaped quotes, preserved currency and same-day order.

### 8. Tutorial restart is an unfinished flow
**Cost:** “Tutorial restarted” promises something Home never displays.

**Evidence:** `OnboardingRestart.tsx` changes a flag and navigates. Source-wide searches found no tutorial implementation or production consumer that starts/completes a tour. Its test checks only flag/navigation.

**Fix/check:** Remove misleading control/copy unless a tutorial is explicitly requested; a new tour is separate feature work. Other preferences and optional demo loading must remain intact.

### 9. Finish targeted DRY/separation work
**Cost:** Add/edit behavior can diverge, and new rules require multiple edits.

**Evidence:** QuickAddDialog and RecordEditDialog duplicate amount parsing, required selections, six fields, and error state. The store mixes persistence with category/default-purse/reassignment rules. CategoryTree counts records and PurseList calculates balances during rendering.

**Fix:** After validation, extract pure rules/selectors and a shared record form/form hook. Keep save/close/delete orchestration in screens; preserve existing cloud layers. **Verify:** Add/edit/delete/category/purse behavior and failed-save input retention remain unchanged, one module at a time. Ordinary finance logic must not move online.

### 10. Three unused page exports impede automatic page downloads
**Cost:** Page code can download earlier than necessary, particularly chart-related code.

**Evidence:** Development logs warn that `ChartsPage`, `CategoriesPage`, and `PursesPage` exports will not be code-split; searches found no external consumers.

**Fix/check:** Remove unused named exports, preserve registered pages. Confirm warnings disappear/direct navigation works; inspect output before claiming byte/time savings.

### 11. Large histories lack a controlled rendering budget
**Cost:** Responsiveness can degrade as records accumulate; magnitude is not benchmarked.

**Evidence:** Records/chart lists render all matches; category/purse rendering repeatedly scans transactions; paths repeatedly search arrays. ChartResult computes slices for bars and reaggregates on checkbox changes. Daily aggregation allocates every selected day; the picker permits 1900–2100. Each save rewrites the whole snapshot.

**Fix/check:** Benchmark first, then index/memoize selectors, skip unused calculations, and paginate/virtualize lists without dropping records from totals. Agree extreme-range handling after measurement. Change on-device persistence technology only if measurements justify it.

## Optional polish and maintenance

### 12. Remove remaining unused UI pieces
No importers were found for `radio-group`, `separator`, `skeleton`, `toggle`, or `tooltip`; four corresponding direct UI packages are referenced only there. Recheck before removal; test and smoke-check pages. Keep Calendar/Popover/Slider, migrations, and intentional examples/demo. Benefit: less maintenance/dependency surface—not guaranteed download savings because unimported files may already be excluded.

### 13. Strengthen checks around uncovered flows
Current tests lack damaged-data recovery, cross-tab saves, account-transition cache tests, request deadlines, and full CSV fidelity. `Charts.test.tsx` mocks ChartResult, leaving real checkbox/line/record-list integration untested. TypeScript is strict but unused/index-protection checks are disabled; lint disables unused-variable checks too.

Add regressions with each fix and a real-chart integration test; tighten checks incrementally and document the test command. Replace parsing-boundary casts with validated results. **No premium/VIP model exists: do not invent one.** Device finance and account-associated backup metadata already have distinct types.

### 14. Update documentation and exceptional screens
README describes a paused empty template. Roadmap has a joined checklist line and omits later chronological-record/running-total additions. Normal screens use color tokens, but `error-page.ts` hardcodes a light fallback; some record/error controls bypass the shared Button. Update docs and harmonize exceptional controls without broad redesign; verify recovery still works when the normal app cannot render.

## Security scan summary

Existing automated results report no findings: app-MCP **2026-11-24**, database **2026-11-24**, dependencies **2026-11-19**. Database/dependency scans are marked **out of date**; no recent deep-scan result was returned.

**Run a fresh deep scan from the Security tab before publishing.** This is not a separate security review; live permission state was not verified, packages were not changed, and the app is not being declared secure.

## Ordered implementation proposal

Approval authorizes **the first block only**, followed by preview verification and a pause for confirmation. Each module starts with failing regression tests and leaves the app working.

1. **Protect the only copy:** recovery/storage errors (1).
2. **One checklist:** shared validation/cycle guard, then faithful CSV compatibility (2, 7).
3. **Stop stale writes/stalled actions:** same-device coordination, bounded requests, account-scoped backups (3–5); verify/pause after each module.
4. **Correct calculations/promises:** date/number fixes; remove unfinished tutorial control (6, 8).
5. **Small structural cleanup:** unused exports/UI first, then shared form and pure rules/selectors (9, 10, 12). No rewrite.
6. **Production checks:** benchmark before optimizing, fill test gaps, tighten checks incrementally, update docs, obtain fresh security results (11, 13, 14).

No implementation begins merely because the audit is complete.
