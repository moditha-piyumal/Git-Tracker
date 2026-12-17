# Phase 9 — Fixed dashboard and chart navigation

The development dashboard keeps the header and signature in view. The
middle area scrolls between five sections containing all six existing
charts. The installed 2.0.0 app and its scheduled task are unchanged.

## Review the screens

These captures use a disposable profile with 400 days of synthetic history
and six repositories. The preview profile has daily backups off. The live
profile still has backups enabled and no pending uploads.

| Screen | What to check |
| --- | --- |
| [First launch](screenshots/phase-9/empty.png) | The empty view links directly to folder settings. |
| [Daily edits](screenshots/phase-9/overview.png) | Controls, statistics, achievement indicators and the first navigation dot stay in view. |
| [Commits](screenshots/phase-9/commits.png) | The date labels clear the animated footer. |
| [Cumulative net lines](screenshots/phase-9/net-lines.png) | The lifetime series has its own page. |
| [Repository contributions](screenshots/phase-9/repositories.png) | The comparison shares a page. Duplicate names have distinct IDs in the legend and full paths in tooltips. |
| [Run status](screenshots/phase-9/runs.png) | The last chart and caption are fully accessible. |
| [Full History](screenshots/phase-9/history.png) | The signature and controls sit outside the scrollable content. |
| [Compact](screenshots/phase-9/small.png) and [wide](screenshots/phase-9/large.png) | Controls and charts adapt to window size. |

## Navigation

Scroll with the wheel or touchpad, press Page Up or Page Down, or click a
dot on the right. Home and End jump to the first and last pages. On short
windows an oversized page can scroll within its contents before advancing.
Below 651 pixels of content width the repository charts stack vertically.

The fixed header displays the current and longest streak, average edits,
and all ten milestone indicators. Hover or focus an indicator for its
threshold and, when earned, its date. The backup indicator reflects the
local copy to the sync folder. Only the sync client confirms cloud upload.
On very short windows the secondary status row is hidden to preserve space.

The motivational quote and ember animation share a reserved strip above
the signature. The particles stay within the strip. The effect pauses when
hidden and respects the Windows reduced-motion setting.

## Checks

- All 26 Node tests and all three Electron suites passed. The layout test
  covers empty states, direct jumps, wheel and keyboard snapping, resizing,
  fixed boundaries and scrolling within the stacked comparison.
- The populated preview reached all five sections. The other suites
  covered chart data, Full History, Settings, backup and recovery.
- The original files and 413-day archive matched their checksums. The live
  database passed integrity and foreign-key checks and remained empty.
- The build configuration includes the new dashboard stylesheet. No
  installer was built or installed in this phase.

The next phase covers the Daily Total Edits time ranges and series
switches. The medal artwork, unlock animation, heatmap and repository time
ranges remain scheduled for later phases.
