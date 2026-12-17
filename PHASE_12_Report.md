# Phase 12 — Contribution calendar

The fourth dashboard page shows a Monday-first calendar for the current
year. Year arrows go back to the first year of recorded activity. Hover
over a day to read the count, click to select it, or use the arrow keys to
move one day or one week. The repository search accepts a name or path.
Selecting a repository affects only this heatmap.

## Screens for review

All captures use isolated test profiles. The backup indicator and activity
counts belong to those profiles.

| View | What to check |
| --- | --- |
| [Default](screenshots/phase-12/overview.png) and [wide](screenshots/phase-12/large.png) | All twelve months fit between the header and footer. |
| [Search](screenshots/phase-12/search.png) | Two repositories called Portfolio are distinguished by ID and folder. |
| [Filtered calendar](screenshots/phase-12/repo.png) | The sample day changes from 458 edits overall to 102 for one repository. |
| [Previous year](screenshots/phase-12/previous.png) | Stripes distinguish untracked days from recorded zeroes. |
| [Compact](screenshots/phase-12/compact.png) | Narrow windows use fewer columns and let the calendar scroll. |
| [Empty profile](screenshots/phase-12/empty.png) | No historical activity is assumed. |

Total edits equal additions plus deletions. Recorded zeroes are grey. The
red-to-yellow bands represent 1–49, 50–99, 100–249, 250–499 and 500+
edits. Upcoming days have a faint outline. Missing records remain missing
when filtering by repository, including for repositories removed from
tracking.

## Laptop workload

- The date grid loads on demand. One indexed SQLite query returns at most
  one year of daily counts for the chosen scope. Typing in the search box
  filters local names and paths without any per-keystroke database queries.
- The entire grid fades in over 260 ms. Only the selected day gets a
  650 ms glow. Rapid changes cancel unfinished effects. No continuous
  animation loop, background poll or extra Git scan was added.
- The Electron test counted two single-play effects during a filter change
  and zero after 850 ms. It also found zero running effects offscreen,
  under simulated document hiding and with reduced motion enabled. These
  checks cover calendar animations only. CPU usage and battery duration
  were not benchmarked.

## Verification

All 28 Node tests and five Electron suites passed. Coverage included leap
day, all six colour levels, keyboard navigation, duplicate repository names,
filter isolation, scroll snapping, medals, Settings and encrypted recovery.
The original files and 413-day archive matched their checksums. The live
database remains empty and passed integrity and foreign-key checks. Live
backups remain enabled. The installed app and scheduled task are unchanged.
Phase 13 has not started.
