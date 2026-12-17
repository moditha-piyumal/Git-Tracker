# Phase 13 — Achievement markers on cumulative net lines

The third dashboard chart shows a shield for every dated achievement. Hover
over a shield or focus it with Tab to highlight its connector and read its
name and date. Click the shield or press Enter to open the medal gallery.
The chart uses the saved first crossing even if the lifetime total falls.

## How the first medal looks after five million lines

The [ten-year chart](screenshots/phase-13/wide.png) uses 3,653 sample days.
The first two thresholds were reached on 17 and 18 December 2016. The final
threshold was reached on 17 December 2026 at 5,001,250 net lines. At the
default size the first two dates were about 0.24 pixels apart.

The small dots on the curve can coincide at that scale. Each shield has
its own independent button. [Focus the 10K shield](screenshots/phase-13/wide-first.png)
to see the first point highlighted, then [open the medal](screenshots/phase-13/earliest.png)
to check the original date and replay the animation.

## Three layouts compared

The same ten-year dataset and 984 × 735 content area were used for all
three. The centre hit test checked which button Electron returned at the
centre of every shield.

| Placement | Centres hitting their own medal | Observations |
| --- | ---: | --- |
| [Directly on each point](screenshots/phase-13/direct.png) | 7/10 | Seven overlapping pairs. The last shield extended beyond the chart. |
| [Evenly spaced along the top](screenshots/phase-13/rail.png) | 10/10 | Separate buttons, but long lines crossed much of the curve. |
| [Adaptive placement](screenshots/phase-13/adaptive.png) | 10/10 | No clipping or overlapping buttons. Nearby medals share an edge and isolated ones stay near the curve. |

The adaptive version is in the dashboard. It reserves a row inside the
chart for [short windows](screenshots/phase-13/small.png) and very steep
clusters. [Multiple medals on the same day](screenshots/phase-13/same-day.png)
retain separate buttons. Dates with missing underlying records use dashed
connectors to the date axis. The chart leaves gaps in the line and uses
elapsed calendar time for horizontal spacing.

## Verification

- 30 Node tests passed, including 6,336 generated layout cases covering
  widths, heights, marker counts and clusters. All six Electron suites passed.
- The marker suite generated 7,306 dates spanning twenty years. It tested
  984 × 735, 1370 × 880, [790 × 615](screenshots/phase-13/compact.png) and
  480 × 390. It checked nine positions within each button, verified chart
  coordinates and sent mouse input to the button centres.
- All 120 clicks opened the expected name and earned date. These included
  40 clicks across the four sizes, 10 after a decline and missing dates,
  60 with all thresholds crossed together at the beginning, middle or end,
  and 10 with only a single recorded day. The first medal also opened with
  Enter. The tests did not add a continuous animation or polling loop.
- All screenshots use synthetic activity in isolated profiles. The live
  database remained empty and passed integrity and foreign-key checks.
  The original files and 413-day archive matched their checksums. The
  installed application and scheduled task were left unchanged.

Phase 14 has not started.
