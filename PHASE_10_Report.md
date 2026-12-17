# Phase 10 — Daily total edits

The development dashboard opens on the last 30 calendar days, including
today. Total edits and the 7-day and 30-day moving averages start on.
Lines added and lines deleted start off. Each switch works independently.
The selection survives range changes and dashboard refreshes. Reopening
the dashboard restores the defaults.

## Review the chart

These screenshots use a temporary profile with synthetic activity. The
backup indicator belongs to that profile. Live backups remain enabled.

| View | What to check |
| --- | --- |
| [30 days](screenshots/phase-10/overview.png) | The cyan total and two dashed averages are visible by default. |
| [50 days](screenshots/phase-10/all-lines.png) | Green additions and red deletions are switched on alongside the other lines. |
| [3 months](screenshots/phase-10/small.png) | The chart and controls fit a compact window. |
| [6 months](screenshots/phase-10/six-months.png) | The dates and switches stay clear of the plot and footer. |
| [1 year](screenshots/phase-10/year.png) | The longest range still shows individual days. Full History remains available. |
| [All lines off](screenshots/phase-10/off.png) | A prompt explains how to bring the chart back. |
| [Fresh profile](screenshots/phase-10/empty.png) | The first-run shortcut to folder settings remains available. |

## Data and verification

- Range buttons slice one calendar year of daily values from the dashboard
  snapshot. They affect only this chart. Averages include earlier days
  outside the visible range and require a complete 7 or 30 days of records.
  Untracked days leave gaps. Recorded zeroes remain visible.
- All 27 Node tests passed, including leap-year coverage and the first
  moving average in the one-year view. All three Electron suites passed
  after adjusting the minimum chart height for shorter windows.
- Electron checks covered the five ranges and switches, dashboard refresh,
  no recorded days, recorded zeroes, unavailable averages, navigation,
  resizing, Full History, Settings, backup and restore. At very small
  sizes the chart page can scroll within the fixed header and footer.
- The original files and 413-day archive matched their checksums. The
  live database passed integrity and foreign-key checks and remains empty.
  No history was imported. The installed app and scheduled task are unchanged.

Phase 11 awaits review.
