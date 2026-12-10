# Architecture rules

- Device storage (localStorage finance store) is the source of truth; the cloud `backups` table only holds manual, user-triggered snapshots (max 10 per user, trimmed by trigger). Why: accounts are optional and no feature may depend on being online or signed in.
- Cloud backup access goes through `requireSupabaseAuth` server functions using the RLS-scoped client, never the admin client. Why: the server must not trust the client, and owner-only row rules stay the guard.
- Cloud RPC wrappers delegate to server-only parcel helpers; a shared schema validates snapshots before writes and restores, and metadata is derived server-side. Why: malformed or caller-forged parcel labels must never become trusted finance data.
- Keep production starting state separate from test fixtures; load optional sample records through a lazy demo module and merge them only into a record-free device, preserving categories, purses and preferences. Why: new users must never receive automatic demo transactions or lose personal data when trying the demo.
- Log device mutation outcomes at the persistence boundary using action/event only, and share recoverable error-message handling at UI boundaries. Why: failed writes remain diagnosable without exposing financial data or losing actionable recovery instructions.

- Chart filtering and daily/category aggregation live in the finance chart helpers; the chart screen coordinates explicit selections and the result renders them. Why: the date and drill-down rules remain testable independently from visualization.

- Finance schemas are browser-safe and shared by hydration, imports, mutations and cloud snapshots; legacy conversion precedes validation. Why: no entry point can introduce finance data that another entry point rejects.
- Keep finance mutation rules pure and persist validated commands in independent localStorage journal keys with an immutable baseline; the legacy snapshot is a compatibility cache. Why: overlapping tab writes cannot erase another tab's saved command, while ordinary mutations remain synchronous and offline.
- Preserve damaged raw device data and require recovery export plus explicit reset; archive raw storage before resetting its journal epoch. Why: an invalid state must never be silently replaced or destroy the only recoverable copy.
- Account subscriptions use one reference-counted session store; cloud list keys include the account identity and asynchronous mutations guard account/device changes. Why: stale account labels and late restores must not affect another account or newer device edits.
- CSV has a versioned metadata row and preserves all finance fields through a maintained parser; accept legacy CSV explicitly. Why: transferring data must not silently discard currency, icons or chronological ordering.
- Browser downloads use the shared download helper. Why: normal backups and recovery copies need identical file handling.
- Add and edit dialogs use one record draft form; dialogs own persistence and lifecycle, and keyed edit sessions reset drafts on record changes. Why: field validation and retry behavior must remain consistent without coupling form fields to store mutations.
- Category counts and purse balances are calculated through finance selectors, not per-row view calculations. Why: aggregate rules remain shared and independently testable.
- Keep the removed tutorial control disconnected from production while its unchanged legacy test still imports it. Why: cleanup must not delete or weaken an existing test contract.
