# Phase 6 — Git Tracker 2.0.0 for Windows

The Windows x64 setup wizard is in [dist/Git-Tracker-Setup-2.0.0.exe](dist/Git-Tracker-Setup-2.0.0.exe).
This build is 124,299,487 bytes and unsigned. Windows may show an unknown
publisher warning. The SHA-256 for this build is
`ae038707c8e45d8aa835ec608955bc4dae0da9a4a6d5aafc03c075105e951888`.

## What installation will do

- Install for the current Windows user by default and create Git Tracker
  shortcuts on the desktop and Start menu. The application, installer,
  uninstaller and windows use [the supplied icon](assets/git-tracker.ico).
- Run tracking with the installed executable. Git for Windows must be on
  PATH. Node, npm, the project directory and an internet connection are
  unnecessary for the installed dashboard and local tracking.
- Point the existing Git Tracker daily task to the installed executable
  with `--scheduled`, preserving its local time and enabled state.
  A new task defaults to 23:00. The task exits after one run. There is no
  tray process or periodic scan. After installing, use the installed app
  to edit the schedule, since saving it from the development checkout
  points the task back to the checkout.
- Keep using `%APPDATA%\Git Tracker` for the v2 database, settings and
  local backups. No historical data is imported. Google Drive for desktop
  remains a separate prerequisite for online sync when enabled.
- On normal uninstall, remove only the owned task pointing at this copy
  and retain the profile. Upgrades skip task removal.

## Verification

- Tested the compressed installer payload and matched the extracted
  executable and application archive against the files used in testing.
  All six embedded icon sizes match the supplied ICO in both executables.
  Checked the packaged source files and exclusions for databases, user
  settings, logs, keys, backup archives and test data.
- Used an isolated Windows profile directory and a temporary Git repository
  to verify an empty start, manual tracking, daily tracking, duplicate
  suppression, a single counted commit and SQLite integrity.
- Loaded the packaged code in a separate test runtime. The dashboard icon,
  empty and populated history views, offline chart and zoom reset, folder
  selection, schedule controls, encrypted backup and restore checks passed.
  The tests simulated folder dialogs and schedule changes.
- Checked task creation, disabled schedule migration, ownership checks and
  removal with in-memory Windows definitions. The live task was read only.
  It remains enabled at 23:00 and runs the development checkout.
- All 16 existing automated tests passed. The original history and the
  413-day archive matched their recorded hashes. The live v2 database passed
  integrity checks with zero repositories, recorded days and runs.

The setup wizard was not run on this computer. Actual shortcut creation,
task registration by the installer, upgrade and uninstall still need a
Windows installation test. Phase 7 has not started.

## Rebuild

From the repository root on Windows x64, using Node 24 and npm, run

```powershell
npm ci --prefix packaging --ignore-scripts
npm run dist:win
node packaging/verify.cjs
powershell.exe -NoProfile -File packaging/task-check.ps1
```

The build uses the separate lockfile in `packaging` and downloads build
tools when needed. The two verification commands check package contents
and simulate scheduler operations without installing the app. Each new
installer should have its own checksum recorded.
