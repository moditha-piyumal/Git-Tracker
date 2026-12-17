# Phase 2 — Fresh local storage

The dashboard, tracker and verifier use the same Windows user profile. The
application initializes the schema before reading it. Starting it again keeps
existing rows and achievements. No startup code copies legacy or demo data.

| Path under `%APPDATA%\Git Tracker` | Purpose |
| --- | --- |
| `data\gittracker.db` | SQLite history, repository list, runs and settings |
| `data\unlocked_badges.json` | Unlocked achievements |
| `data\tracker.lock` | Temporary lock during tracking |
| `logs\` | Tracker and dashboard logs |
| `config\` | Reserved for configuration files |
| `backups\` | Reserved for future backups |

An unconfigured tracker exits before scanning, recording a run or adding a
zero-activity day. The dashboard disables manual tracking when there are no
active repositories. Folder selection is deferred to Phase 3. Windows scheduled
tasks have not been changed.

The optional `GIT_TRACKER_DB_PATH` dashboard override opens a demo database
read-only. Preview mode disables tracking and badge persistence. Leave this
variable unset for normal use.

## Verification

The fresh profile contained zero repositories, daily totals, repository
statistics, runs, settings and badges. SQLite integrity and foreign key checks
passed. Checksums of the legacy database, its sidecar files, badges and the
Phase 1 archive were unchanged.

The storage tests use a temporary profile. They cover an unconfigured launch,
the in-memory smoke test, repeat initialization, persistence, health checks,
locks and logging. Run them from the project root with a Node version that
matches the installed native SQLite module. The current checkout was tested on
Node 20.11.0 and Electron 38.3.0.

```powershell
node --test tracker/tests/storage.test.js
```

The dashboard and history handlers and renderers were also checked with a copy
of the empty database and simulated window controls. No live GUI session or
scheduled task was launched during verification.
