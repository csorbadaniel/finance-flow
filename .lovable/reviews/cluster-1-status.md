# Cluster 1 — implementation status

## Implemented

- Shared browser-safe finance validation covers storage hydration, imports, mutation commands and cloud snapshots. Invalid amounts, calendar dates, types, currencies, references and category trees are rejected.
- Device storage distinguishes usable, damaged and unavailable states. Damaged raw content is preserved; Settings provides a recovery download, cancellation and explicitly confirmed reset with a retained recovery archive.
- Pure finance commands are saved in independent journal keys, replayed deterministically and communicated across tabs. The legacy snapshot remains a compatibility cache. Cache reuse avoids replaying unchanged command prefixes on ordinary reads.
- Finance mutation rules now live outside the store. Shared selectors provide category descendant counts and signed purse balances for the component-structure cluster to consume.
- Versioned CSV transfers preserve currency, category icons, notes and creation timestamps. A maintained parser handles quoting; legacy CSV remains supported and defaults missing currency to HUF. JSON and cloud snapshots share the validator.
- One reference-counted account session subscription serves account consumers. Cloud list keys include the account identity; stale queries are cancelled/removed, signed-out lists hidden and pending confirmations cleared. Async operations guard account changes; restores also reject results when newer device changes occurred.
- Calendar-month totals, export filenames, optional demo dates and the displayed existing build date use local calendar dates and YYYY-MM-DD. Currency formatting remains unchanged by explicit user instruction.
- Parsing casts were removed from finance import and cloud validation, and cloud database translation is structurally checked against its generated JSON type. No premium model was invented.

## Impact zone

Home, Records, Categories, Purses and Charts share the finance store and rules. Settings additionally uses recovery, import/export, demo and cloud backups. Account state also affects the navigation menu and sign-in affordances.

## Verification

- Full Vitest suite, run with two workers in America/Los_Angeles: **152 passed, 1 failed; 153 tests across 28 files**.
- Latest application compiler signal: **build OK**.
- Actual preview flows verified: simultaneous record saves in two tabs and read-back after reload; complete CSV export/import round-trip; damaged-copy download, cancel and explicit reset; mobile recovery without horizontal overflow; authenticated cloud upload, restore onto an emptied device and read-back through Records; deletion of test-created backups; sign-out hiding cloud labels while preserving device records.
- No runtime errors observed in those browser checks. Test-created cloud backups were removed.
- Existing tests were not weakened, skipped or given new expectations or fixtures. New regression tests were added.

## Blocking conflict

The existing `DemoData.test.tsx` test “does not offer to load demo data when records already exist” starts with no categories, then creates a record referencing category `personal`, which does not exist. Strict reference validation now correctly rejects this setup before its assertions execute.

The user explicitly instructed that test remain unchanged. Accepting that invalid record would undo the requested integrity fix; silently inventing its category would introduce unrequested business behavior. Therefore the suite is not fully green and **Cluster 1 is not complete**. Resolving this requires an explicit change to the conflicting requirement, not suppression of the test or weakening validation.

Project-wide compiler-flag tightening remains pending while this conflict is unresolved. The broader record-form/view restructuring, request deadlines, benchmarking and final audit reconciliation belong to later clusters, which have not started.

## Preview checks the user can repeat

1. Open two tabs, add different records, then reload Records and confirm both remain.
2. In Settings, export CSV, import that downloaded file, and check dates, notes, currency and totals remain unchanged.
3. With a signed-in test account, back up, restore and sign out; Records should remain available on the device.
4. Use only a disposable browser profile for damaged-data recovery testing; never intentionally corrupt personal finance storage.

Cluster 2 remains held. No full audit reconciliation or production-security claim has been made.