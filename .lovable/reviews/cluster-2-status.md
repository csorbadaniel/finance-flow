# Cluster 2 status

## Implemented

- One shared record form owns add/edit fields, validation and retained drafts after rejected saves. Dialogs retain store calls, success messages, closing and confirmed deletion.
- A keyed edit session resets fields and delete confirmation when selecting a different record.
- Category subtree counts and purse balances use the existing finance selectors instead of repeated row-level calculations.
- Removed unused named page exports from Categories, Purses and Charts.
- Removed five unreferenced UI files and four associated direct dependencies.
- Removed the tutorial restart control from Settings and corrected its page description. The disconnected compatibility component remains because an unchanged existing test imports it.

## Verification

- Red phase: shared-form tests initially failed because the form did not exist; category regression demonstrated missing descendant counts.
- Affected suite: 39 tests passed across 10 files.
- Full suite: 155 passed, 1 failed across 30 files. The sole failure is the unchanged demo test that inserts a record referencing an unknown category. No existing tests were edited, skipped or deleted, and validation was not weakened.
- Latest automatic compiler signal: build OK.
- Preview: desktop add, edit, reload and confirmed delete; mobile add/edit/delete, empty reopened add draft and no horizontal overflow; Categories/Purses/Charts/Settings/sign-in/sign-up navigation; tutorial restart absent from Settings. Screenshots inspected; no runtime errors observed.

## Impact and pause

Home, Records, Categories, Purses and Settings presentation code changed; three unused route exports were removed. No cloud functions, storage rules, migrations, sample records or currency formatting changed.

Cluster 2 implementation is finished, but the all-tests-pass completion requirement remains blocked by the unchanged demo-test conflict. Cluster 3 and final audit reconciliation remain paused until explicitly authorized.

Try Home → Add record, then Records → edit and confirm delete. Open Settings to confirm the tutorial restart is absent.