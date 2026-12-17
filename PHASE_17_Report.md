# Git Tracker 2.1.0 for Windows

Installed on 17 December 2026 for the current Windows user. The upgrade
from 2.0.0 completed with installer exit code 0. Windows lists one Git
Tracker installation. The desktop and Start menu shortcuts both resolve
to `%LOCALAPPDATA%\Programs\Git Tracker\Git Tracker.exe`.

## First use

Open Git Tracker and go to **Settings → Tracking → Add folders**.
Choose your project folders, then select **Save & scan**. The live profile
still has no scan folders, repositories, tracked days, runs or medals. Until
folders are chosen, the task skips tracking and continues backing up the
profile. The 413-day historical archive remains separate.

The task is enabled for **11 PM local time every day** in the signed-in
Windows session, with missed-start recovery enabled. The dashboard can stay
closed. The task invokes the installed executable with `--scheduled`.
An on-demand run of that registered task at 8:32 PM returned 0 and retained
the next 11 PM trigger. The automatic 11 PM trigger was not observed during
this release check.

For recovery after losing this PC, use **Settings → Backup & recovery →
Export recovery key** and keep the exported key in private offline storage
separate from Drive. No recovery key was exported during testing.

## Backup and data checks

The task created an encrypted backup in the configured private Google Drive
folder. Drive reported owner-only access for both the folder and backup. The
local, synced and remote SHA-256 values matched. There were no pending
copies or warnings.

Both the pre-upgrade backup and new backup restored successfully in
isolated databases. A rollback retained the previous test record.
An incorrect key and altered archive were rejected. A separate test with
populated data verified all five tables, saved folders, the 10K medal and
rollback. No restore wrote to the live profile.

The live database, badge file and Windows-protected key matched their
pre-upgrade hashes after installation, scheduled execution and dashboard
launch. The backup destination and automatic setting were preserved.
SQLite integrity and foreign key checks passed. All legacy originals and
the 413-day archive matched their recorded checksums.

## Release checks

- All 38 Node tests and nine Electron suites passed. The window tests used
  a separate packaged Electron 45.8.0 runtime loading the release archive
  with disposable profiles. Settings tests used simulated pickers and
  scheduler edits. The installed executable, application archive and
  native SQLite module matched the tested build byte for byte.
- The actual installed dashboard opened with its renderer, responded to
  a Windows message and closed. No new renderer errors were recorded.
- The installed executable tracked six commits over four days from two
  same-named temporary Git repositories, including an inactive day. It
  excluded both older commits, skipped a duplicate scheduled scan and
  preserved the totals on a manual rerun.
- The package verifier checked source files, private-data exclusions,
  native SQLite and every embedded size of `assets/git-tracker.ico`.
  In-memory task tests covered fresh registration, migration of a disabled
  schedule, task ownership and removal.

## Release files

The [Windows x64 installer](dist/Git-Tracker-Setup-2.1.0.exe) is 124,319,153
bytes. It is unsigned. Windows may display an unknown-publisher warning.
The [SHA-256 file](dist/Git-Tracker-Setup-2.1.0.exe.sha256) accompanies it.
The previous 2.0.0 installer remains in `dist`.

Installer SHA-256
`24d248a5a61c8e25bf12de5e43f834abfbaf63dd0818b6f626cedc294e5ca501`
