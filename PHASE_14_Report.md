# Phase 14 — Full History

Open **View Full History** to see **All Time** with **Total edits** on.
Switch on **Lines added** or **Lines deleted** to compare them. Changing
the range keeps those choices and resets zoom. The total net lines and
earned shields always reflect lifetime progress.

## Preview

These screenshots use synthetic data from 17 December 2016 through
17 December 2026. The gaps represent days without tracking.

| Range | Points drawn for Total edits at 1184 × 735 |
| --- | ---: |
| [All Time](screenshots/phase-14/all.png) | 146 |
| [2 years](screenshots/phase-14/two-years.png) | 131 |
| [1 year](screenshots/phase-14/year.png) | 113 |
| [6 months](screenshots/phase-14/six-months.png) | 183 |

The chart adapts to the window width and visible dates. In overview mode,
each short section keeps the highest and lowest values of every enabled
line on their original dates. Gaps remain visible. Hover reads the daily
record for the date under the pointer. At a scale where several days
share a pixel, zoom in to reach each individual day.

Use the mouse wheel or the plus and minus buttons to zoom, drag horizontally
to pan, and choose **Reset zoom** to return to the selected range. The
[daily view](screenshots/phase-14/zoom.png) shows all three lines and
the values for 18 September 2026. The [800 × 615 view](screenshots/phase-14/compact.png)
wraps the medals. At [480 × 390](screenshots/phase-14/small.png), the chart
and date labels fit above the footer. Scroll down to see lifetime progress.

## Verification

- All 34 Node tests passed, including calendar cutoffs on leap day,
  empty periods, single days, extrema, gaps, resizing and daily detail.
- All seven Electron suites passed in isolated profiles. The Full History
  suite exercised a 20-year sample, an 11-day gap, a large spike, all four
  ranges, switch combinations, hover, wheel input, drag panning, zoom
  buttons, reset and the lifetime total. Pinch zoom remains enabled.
  Physical touchpad gestures were not tested.
- The other suites covered cumulative markers, dashboard layout, metrics,
  medals, the contribution calendar and settings including backup and recovery.
- The original files and historical backup matched their checksums. The live
  database remained empty and passed SQLite integrity and foreign key checks.
  The installed application and scheduled task were left in place.
