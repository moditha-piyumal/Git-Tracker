# Phase 4 — Daily tracking and missed days

Windows has one enabled Git Tracker task for this profile. The daily trigger
is set to 23:00 local time. In **Settings → Daily tracking**, change the time
or switch automatic tracking off, then choose **Save schedule**. Folder
selections use the separate **Save & scan** button. No project folders were
selected during setup.

## How it runs

- Windows launches the project’s Electron runtime with `tracker/scheduled.js`
  as a windowless entry point. The process exits when tracking finishes.
- The task uses the signed-in user's standard privileges, allows battery power,
  and does not wake a sleeping PC. Windows can queue a missed start until the
  account is available. Dispatch can be delayed. See Microsoft's notes on
  [StartWhenAvailable](https://learn.microsoft.com/en-us/windows/win32/taskschd/tasksettings-startwhenavailable)
  and [interactive logon](https://learn.microsoft.com/en-us/windows/win32/taskschd/principal-logontype).
- An empty folder list produces no activity records. A successful automatic
  run suppresses another automatic scan on that local date. Manual tracking
  stays available. An exclusive lock prevents concurrent scans.
- This development task references the current checkout and its installed
  Electron runtime. If the checkout moves, save the schedule again from its
  new location. Installer integration is deferred to Phase 6.

## Recovery boundaries

Each root starts on its first selected local date. The next run reads Git
from the last recorded local day for each repository, inclusive. This captures
commits after the previous scan and covers intervening inactive dates. A
repository read failure leaves its prior rows intact for a later retry.
The tracker counts non-merge commits reachable from the current checkout,
grouped by local committer date. Uncommitted changes and commits unreachable
from that checkout are outside this calculation.

Removing a folder keeps the old rows. Adding it back starts a new tracking
period. Switching off the schedule alone keeps folders selected, so a later
manual or automatic run can still recover the intervening days.

## Verification and rollback

Windows confirmed a disabled test time and the final enabled 23:00 schedule.
An on-demand launch through Task Scheduler returned exit code 0 with no
folders configured. A real shutdown or sleep cycle was not performed.
The daily trigger and missed-start option were verified in Windows.

Eleven automated checks passed on Node 20 and Electron's Node runtime.
Temporary Git repositories covered a late commit, a midnight commit, a
zero-activity day, duplicate prevention, a failed repository, folder removal
and the fresh-start boundary. The Electron window test used a simulated
schedule to verify changing time, disabling, enabling and reopening Settings.
The real profile remained empty and the legacy checksums matched.

Verified copies of the two previous task definitions are in
`%APPDATA%\Git Tracker\config\legacy-tasks`. The old daily and verification
tasks were disabled after testing the replacement. The older disabled task
was left alone. To revert the schedule, turn the new task off before
re-enabling the former tasks in Windows Task Scheduler as administrator.
Restoring the schedule does not restore the old application or database.
