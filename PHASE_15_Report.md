# Phase 15 — Repository contributions

[Compare the two charts](screenshots/phase-15/comparison.png) in the repository
section of the dashboard. Both periods end on the current local date. Last 30
Days includes today and the preceding 29 dates. Last Year covers the rolling
year through today, using the same calendar boundaries as Full History.

Each centre shows the sum of additions and deletions recorded for repositories
in that period. A repository keeps the same colour across the two charts even
when it changes rank. [Hover over a slice or row](screenshots/phase-15/hover.png)
for the full name, edit count and percentage. Repositories with the same name
have distinct IDs and their full paths appear in the details.

## Reading the sample

All screenshots use synthetic data in isolated profiles. Their backup and
tracking status belong to those profiles.

| Period ending 17 December 2026 | Total edits | Leading repository | Edits | Share |
| --- | ---: | --- | ---: | ---: |
| Last 30 Days | 18,420 | git-tracker | 7,210 | 39.1% |
| Last Year | 153,040 | atlas-web | 57,190 | 37.4% |

With up to six contributing repositories, each gets a slice. With seven or
more, the top five get individual slices. Select the grey slice or the
**Others** button to [inspect the remaining repositories](screenshots/phase-15/others.png).
Their percentages use the entire period as the denominator. The example
groups five repositories with 1,130 edits, or 6.1% of the 30-day total.

## Layout and verification

- The charts stay together at [984 × 735](screenshots/phase-15/size-984.png).
  At [800 × 615](screenshots/phase-15/size-800.png) and
  [660 × 560](screenshots/phase-15/size-660.png), names and percentages
  move beside the rings. Hover for exact counts.
- At 480 × 390, scroll from [Last 30 Days](screenshots/phase-15/size-480.png)
  to [Last Year](screenshots/phase-15/small-year.png). An
  [empty recent period](screenshots/phase-15/quiet-month.png) leaves the
  yearly chart available.
- All 35 Node tests passed. Date checks included leap day, the first and
  last included dates, future entries and an inactive repository.
- All eight Electron suites passed. The new repository tests covered up to
  300 repositories, including a 295-entry Others list, duplicate names,
  small shares, hover, mouse clicks, Escape, resizing and refresh.
- The original files and 413-day archive matched their checksums. The live
  database remained empty and passed integrity and foreign key checks.
  The installed application and scheduled task were unchanged.
