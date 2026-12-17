# Phase 7 — Installed and verified

Git Tracker 2.0.0 was installed for the current Windows user on 17 December
2026. Both the desktop and Start menu shortcuts resolve to
`%LOCALAPPDATA%\Programs\Git Tracker\Git Tracker.exe`. Windows registered
the application and uninstaller. The installed executable, app archive
and native SQLite module match the tested Phase 6 files.

## Daily operation

The existing Windows task now runs the installed executable with
`--scheduled`. Its single daily trigger remains enabled at **11 PM local
time**, with missed-start recovery enabled. The previous task definition is
in `%APPDATA%\Git Tracker\config\preinstall-20261217-072834.xml`.

I started the registered task on demand at 7:29 AM local time. Windows
reported exit code 0 and kept the next run at 11 PM. This checked the
actual task action ahead of its first automatic evening run. The dashboard
can be closed. Windows uses the signed-in user's session.

**Scan folders are intentionally unset.** Open **Settings → Tracking →
Add folders**, select the project directories, then choose **Save & scan**.
Until then, the daily job skips repository tracking and still backs up
the existing profile. No legacy history will be imported.

## Backup and recovery

The installed task created an encrypted backup in the private Google Drive
folder. Google Drive confirmed owner-only access, and the local, synced and
server SHA-256 checksums matched. There were no pending uploads or warnings.

The installed recovery code decrypted the synced copy using the current
Windows user's key and restored it over a test record in an isolated
database. The rollback archive retained the test record. A second restore
reproduced all five tables from a populated test profile, with valid SQLite
integrity and foreign keys. The wrong key and a damaged file were rejected.
The live database was never replaced.

**For recovery after losing this PC**, use **Settings → Backup & recovery →
Export recovery key** and save the `.gtkey` file to private offline storage
separate from Google Drive. The live key was not exported during these
tests. Recovery was tested on this PC.

## Additional checks

- The installed dashboard opened, responded to a renderer request and
  closed. A separate test runtime loaded the installed app code to check
  the icon, offline history chart, zoom reset, folder selection, schedule
  controls, backup and restore dialogs. Pickers and schedule edits were
  simulated to protect the live configuration.
- The installed executable tracked two disposable repositories across four
  days with six commits and one inactive day. It excluded earlier history,
  skipped a duplicate scheduled scan and preserved totals on manual rerun.
- All 16 automated tests passed. The live database and protected key hashes
  matched the pre-install values. The live profile still has zero recorded
  days, repositories, runs and badges. The original data and 413-day
  archive matched their recorded checksums.
