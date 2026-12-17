# Phase 11 — Achievement artwork and unlock animations

Select any shield in the fixed dashboard header to open the medal gallery.
Select another shield to inspect its name, threshold and status. Earned
medals show the original crossing date. Locked designs offer a preview.
Press Escape or use the close button to return to the dashboard.

## Review

The screenshots use sample profiles. Dates, activity and backup status in
these examples belong to the test profiles.

| View | What to check |
| --- | --- |
| [All ten medals](screenshots/phase-11/gallery.png) | Each milestone from 10,000 through 5,000,000 cumulative net lines has its own emblem. |
| [Dashboard header](screenshots/phase-11/header.png) | Earned shields retain their colors. A small amber dot marks the next goal. |
| [Unlock announcement](screenshots/phase-11/unlock.png) | The shield appears with a ring, sparks and a sweep of light. |
| [Earned medal](screenshots/phase-11/earned.png) | Replay unlock repeats the effect without changing the award. |
| [Locked medal](screenshots/phase-11/locked.png) | A preview leaves the earned count unchanged. |
| [Compact gallery](screenshots/phase-11/small.png) | All ten choices fit at 480 × 390. |
| [Full History](screenshots/phase-11/history.png) | Dated achievements use the same artwork alongside their names. |

## Behavior

- New medals appear one at a time for 5.2 seconds each. Dismiss an
  announcement or choose View medal. The queue pauses while the gallery
  is open. Windows reduced motion keeps the artwork static.
- A scheduled run can earn medals while the dashboard is closed. The
  dashboard checks for new awards when it opens, refreshes or regains
  focus. The focus check reads one SQLite setting and never scans folders.
- The tracker still owns the award dates. A local display record prevents
  repeat announcements. Clearing that display record can replay announcements
  without changing earned medals. An in-app restore displays saved awards
  silently. No new tables or backup format changes were needed.

## Verification

All 27 Node tests and four Electron suites passed, including multiple
crossings, a later decline, reload, replay, reduced motion, compact layout,
and an encrypted restore with an existing award. The separate offline
preview opened on The Eternal Architect and replayed Dragon of Code.

The live database passed integrity and foreign-key checks and remains
empty. The original files and 413-day archive matched their checksums.
Daily backups remain enabled. The installed app and scheduler are unchanged.
Phase 12 has not started.
