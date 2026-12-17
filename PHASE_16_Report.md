# Phase 16 — Dashboard refinements and testing

## Visual review

The screenshots use synthetic data in isolated development profiles. The
dates, totals, achievements and backup status in these examples belong to
those profiles.

| Section | What to look for |
| --- | --- |
| [Daily total edits](screenshots/phase-16/edits.png) | The selected range and switches survive a data refresh. A missing date interrupts the moving averages. |
| [Commits per day](screenshots/phase-16/commits.png) | The example has 141 commits across 28 recorded days. Recorded zeroes touch the axis and the two untracked dates leave a gap. [Hover detail](screenshots/phase-16/commits-hover.png) shows the full date and count. |
| [Cumulative net lines](screenshots/phase-16/net.png) | Six dated achievements over 20 years. Unchanged data keeps the existing curve and medal buttons. |
| [Contribution calendar](screenshots/phase-16/calendar.png) | The year, searchable repository filter and red-to-yellow scale remain local to this section. |
| [Repository contributions](screenshots/phase-16/repositories.png) | Both periods retain consistent colours. An unrelated refresh leaves an open Others list in place. |
| [Run duration and status](screenshots/phase-16/runs.png) | Green circles indicate success and red triangles indicate failure. [Hover detail](screenshots/phase-16/failed-run.png) shows the local time, duration, outcome and number of repositories scanned. |

The commits and run charts were checked at seven sizes from 480 × 390 to
1320 × 830. The compact layout keeps the bottom axes above the footer.

| Window | Commits | Runs |
| --- | --- | --- |
| 800 × 615 | [View](screenshots/phase-16/commits-800.png) | [View](screenshots/phase-16/runs-800.png) |
| 480 × 390 | [View](screenshots/phase-16/commits-480.png) | [View](screenshots/phase-16/runs-480.png) |

## Refresh and performance

- On return to the dashboard, Git Tracker checks the local date, latest
  run ID and award record. A scheduled run can now refresh the charts
  even when it earns no medal. Eight unchanged focus events triggered
  zero full refreshes. This adds no polling, folder scans or scheduled tasks.
- The footer retains the random quotes and pauses decorative motion when
  the dashboard loses focus or becomes hidden. The calendar still loads on
  demand. Reduced motion was checked across all six sections.
- Repository totals are grouped by ID before attaching names and paths.
  On one in-memory SQLite fixture with 7,305 daily records, 200 repositories
  and 146,000 repository-day rows, median data preparation fell from
  **114.24 ms to 67.65 ms**. The comparison alternated old and new code,
  discarded two warmups and measured nine calls per version. Every original
  result field matched. This measures database and calculation work only.
- A separate Electron test refreshed a dashboard with 7,302 recorded days
  twelve times. The final run took **33–56 ms** per refresh, with a
  **38 ms median**. Timing includes process communication and renderer
  updates through completion of the refresh function. It excludes later
  screen painting. All six chart instances and the first header medal
  survived repeated unchanged refreshes. Returning to an empty profile
  removed all six charts.

## Verification

All **38 Node tests** and **nine Electron suites** passed on the final
checks. All 61 JavaScript files under `tracker` passed syntax checks.
Earlier test runs caught a startup error in the medal refresh logic
and the compact previews exposed clipped bottom axes. Both were fixed
before the final run.

The development test suite covers calculations, missed-day recovery,
temporary Git repositories, storage, encryption and restore, dashboard
navigation, charts, settings and reduced motion. The stress tests include
300 repositories, leap-day boundaries, missing durations, actual zeroes,
same-day achievements and 120 marker clicks. The renderer test also
checks the error log and distinguishes an unknown run duration from 0 ms.

Settings tests simulate Windows scheduling and the folder picker. Recovery
tests use temporary data and local backup destinations. No live task,
cloud upload, installer build or installed-app upgrade was performed.
The original files and 413-day backup passed checksum verification.
The empty live database passed SQLite integrity and foreign key checks.
