# Phase 5 — Private backup and recovery

Open **Settings → Backup & recovery**. The daily Windows task now attempts
a backup after tracking. It can run with the dashboard closed. The task must
remain enabled for automatic backups. **Back up now** works independently.

## Before relying on recovery on another PC

1. Choose **Export recovery key** and save the `.gtkey` file on private
   offline storage such as a removable drive. Treat it like a password.
2. Keep it separate from Google Drive and the encrypted `.gtbackup` files.
   Anyone with both files can read the backup. Losing the Windows profile
   and the exported key makes the backups unrecoverable.
3. Check Google Drive for desktop periodically for sync errors. The app
   verifies its folder copy. Only the sync client knows when it is online.

## What's included

Git Tracker takes a consistent SQLite read transaction across the repository,
daily activity, totals, run and settings tables, then includes unlocked badges.
It compresses this data and encrypts it with AES-256-GCM using a fresh nonce.
The local key is protected for the current Windows user with
[Windows DPAPI](https://learn.microsoft.com/en-us/dotnet/api/system.security.cryptography.protecteddata).
Other applications acting as the same user can access that user's secrets.
The archive contains no source code, Google credentials, recovery key, live
SQLite files or legacy archive. The Task Scheduler definition and backup
destination are specific to the computer.

The default local archive directory is `%APPDATA%\Git Tracker\backups`.
The chosen online destination is **My Drive → Git Tracker Backups**.
If the destination is unavailable, the local encrypted copy stays queued.
Each later backup attempts the latest snapshot and up to three pending copies.
The app retains 30 daily versions per key in the active destination. Manual
and local pre-restore copies do not expire automatically.

## Restore

1. On a working installation, choose **Restore backup** and select an
   encrypted file from the synced folder, local backups or a downloaded copy.
2. On the original Windows profile the app tries its protected key first.
   If prompted, select the matching exported `.gtkey` from the original PC.
3. Check the date and counts before confirming replacement. Git Tracker
   validates the archive in memory and saves an encrypted local rollback
   copy of the current profile before replacing its data.
4. Check scan folders, backup destination and schedule after moving PCs.
   Export the new PC's recovery key for its future backups. Keep the previous
   key for older versions.

## Verification

The first manual snapshot and a snapshot made through the actual Windows
task appeared in Google Drive. Both were owner-only and both server SHA-256
checksums matched. The scheduled copy decrypted and passed isolated SQLite
validation. The live profile had zero recorded days and the 413-day legacy
archive stayed separate.

The populated restore test used temporary repositories and a separate
profile. Tests covered key export and import, wrong keys, modified and
truncated files, invalid foreign keys, offline retry, retention, cancellation
and rollback creation. No live profile was replaced. A physical second PC
was not used.
