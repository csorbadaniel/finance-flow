# Cloud backup roadmap

## Audit fix clusters
- [ ] Cluster 1 (approved): protect device data and concurrent writes; shared validation and CSV fidelity; pure finance rules/selectors; account-scoped backups; calendar-date fixes and tighter types. Add regressions, run the full suite, verify preview flows, then pause.
  - Currency formatting remains unchanged per the user's decision.
  - Blocker: existing demo test creates a record with category `personal` despite having no categories; user requires that test unchanged. Strict reference validation correctly rejects it. Do not weaken validation or claim the full suite passes.
  - Verification: 152 tests passed, 1 unchanged demo test failed (153 total, 28 files); latest compiler signal is clean. Preview verified concurrent tab saves/reload, faithful CSV round-trip, recovery download/cancel/reset, mobile recovery layout, authenticated backup upload/restore/delete and sign-out preserving device records. Test-created cloud backups were removed.
  - Type work: shared validated entity/command interfaces and cast-free backup translation are implemented; project-wide compiler-flag tightening remains pending while the suite is blocked.
- [ ] Cluster 2 (implemented; completion blocked by unchanged demo test): shared add/edit record form and keyed edit session; category counts and purse balances use finance selectors; removed three unused page exports, five unused UI files and four dependencies; tutorial control removed from Settings, legacy test-only component retained.
  - Verification: all 39 affected tests pass; full suite has 155 passing tests and the same single demo-test failure (156 total, 30 files). Latest compiler signal is clean.
  - Preview: desktop and mobile add/edit/reload/delete passed; reopening add clears its draft; six content screens open; Settings has no tutorial control; no horizontal overflow or runtime errors observed.
  - Impact zone: Home and Records forms; Categories counts; Purses balances; Settings; Categories/Purses/Charts route exports. No cloud functions, persistence rules, existing tests, fixtures, examples or migrations changed.
- [ ] Cluster 3 (awaiting “Proceed”): request deadlines, recovery/loading states, measured performance and documentation.
- [ ] Final audit reconciliation after all three clusters.

- [x] Block 1: mailbox table, owner-only access and keep-10 rule.
- [x] Block 2: authenticated backup clerk and validation tests; 93 tests pass, signed-in upload/list/get/delete and signed-out rejection verified.
- [x] Block 3: backup hooks; 7 tests.
- [x] Block 4: Cloud backup card in Settings; 107 tests pass.
- [x] Block 5: guest check plus signed-in upload, restore on cleared device and delete verified in the preview.- [x] Cleanup: removed template leftovers, test-only store reset, 30 unused UI components and 24 packages.

## Starting data
- [x] Start new devices without sample transactions, preserve saved data, and move test fixtures out of production startup.
- [x] Add an explicit, non-destructive demo choice in Settings; 114 tests pass, fresh-device/cancel/load/reload verified in the preview; paused for approval.

## DRY merges
- [x] Shared date helpers (YYYY-MM-DD everywhere), one subcategory walker, shared backup summary type; 118 tests pass.
- [ ] Next block (awaiting approval): one payload checker for file import and cloud, finance rules module, shared record form.

## Final polish
- [x] Standardize recoverable errors and add privacy-safe device mutation logging.
- [x] Extend failed-save and restore recovery tests; 125 tests pass. Preview confirmed failed add retains inputs, retry saves, and the record reads back after reload.
- [x] Diagnose the reported hydration warning: the captured mismatch is an extension-injected `nighteye` HTML attribute. All eight pages load without hydration/runtime errors in a clean browser; no app warnings suppressed.

## Charts rework
- [x] Balance pie: show expense categories with net balance above, per user choice.
- [x] Replace wizard with explicit view selection, calendar dates, two-month range slider and 1/3/6-month shortcuts.
- [x] Add live daily bar charts and pie drill-down with synchronized category selectors.
- [x] Verify tests and desktop/mobile flow, then pause for page approval.
- [x] Charts flow approved by the user; 127 tests pass.
