# Phase 8 — Calculation and data consistency review

The fixes are in the development checkout. The installed 2.0.0 application,
Windows task, Drive configuration and production data were left in place.
The desktop shortcut will continue to run 2.0.0 until the planned upgrade.

## Rules now used

- The dashboard reads its totals, charts, repository shares and run status
  in one SQLite read transaction, using one local calendar date.
- A day is active when additions plus deletions are positive. Both streaks
  require consecutive dates. A missed date breaks a historical sequence.
  When yesterday is missing and today is pending, the current streak is
  marked pending recovery until the tracker fills the gap.
- Before today's run, yesterday's streak remains visible. A manual scan
  with positive edits counts immediately. A manual zero stays provisional
  until the daily task finishes or the date passes. A completed daily scan
  with zero edits ends the streak.
- The seven-day card ends yesterday while today is pending. Otherwise it
  ends today. Inactive recorded days count as zero. With missing coverage
  the card shows the number of recorded days, such as 5/7, without
  substituting older rows. Its tooltip shows the end date.
- The 7-day and 30-day moving averages include dates before the displayed
  range. A point requires a full recorded window. Missing observations
  leave gaps. Date ranges use inclusive local dates. For months or years
  the day after the previous calendar anniversary starts the range, with
  the anniversary limited to the last valid date of its month.
- Both views use signed lifetime additions minus deletions. A shorter
  view retains the earlier balance. This measures changes since tracking
  began, not the total size of a repository.
- Contribution charts keep repository IDs separate, show paths for
  matching names, and retain contributions from inactive repositories.
- The ten approved milestones use the first recorded crossing of each
  threshold. A successful complete scan saves dates with its activity in
  the same transaction. A later decline or repeat crossing cannot remove
  or duplicate them. Existing badge names without dates are preserved.
  The first complete scan of existing v2 data checks prior v2 totals as well.
  The encrypted archive includes the new dates in the settings table.

## Verification

All 26 Node tests passed. The 10 new checks also passed with New York and
Auckland time zones. The two isolated Electron suites passed for the six
dashboard charts, Full History, folder selection, schedule controls,
encrypted backup and restore.

| Test | Observed result |
| --- | --- |
| Seven active days, today's scan pending | Seven-day streak and a 2,900-edit average |
| Activity on days 1, 2, 4, 5 and 6 | Longest streak of three, then six after day 3 was recovered with edits |
| Two repositories named site | Two separate contributions |
| Earlier milestone followed by more deletions than additions | Both dashboard and history displayed −100 net lines |
| Two thresholds crossed on February 29, 2024, then all 20,000 lines deleted | Net zero and both original dates preserved after encrypted restore |

The production database remained empty and passed integrity and foreign-key
checks. The original history and archived files matched the Phase 1 hashes.
No test data was added to the live profile.

## Repeating the checks

Use the checkout's Node 20.11.0 runtime and matching native SQLite binding
for the Node tests. The Electron tests use the separate development Electron
binding and isolated profiles under `.tmp`.

```powershell
node --test tracker/tests/metrics.test.js tracker/tests/milestones.test.js tracker/tests/recovery.test.js tracker/tests/folders.test.js tracker/tests/storage.test.js tracker/tests/backup.test.js
& ".\node_modules\electron\dist\electron.exe" tracker/tests/metrics.electron.js
& ".\node_modules\electron\dist\electron.exe" tracker/tests/settings.electron.js
```

The fixed header, scroll snapping, new chart controls, medal artwork and
installer refresh remain in their respective later phases.
