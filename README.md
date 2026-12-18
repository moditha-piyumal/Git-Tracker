# Git Tracker 2.1.1

Git Tracker is a Windows desktop app for following your coding activity across several Git repositories. Choose your project folders once, then use the dashboard to see how many commits and line edits you recorded, which repositories contributed most, and how your activity changed over time. Tracking and charts run locally in a SQLite database. An optional encrypted backup can be copied to a private Google Drive folder through Google Drive for desktop.

[Get started](#get-started) · [How tracking works](#how-tracking-works) · [Read the dashboard](#read-the-dashboard) · [Backup and recovery](#backup-and-recovery) · [Build from source](#build-from-source)

![Daily edits dashboard with a date range selector, moving averages, streaks, and achievements](screenshots/phase-16/edits.png)

*The screenshots in this guide use sample activity.*

## Get started

You need **Windows x64** and **Git for Windows** on your PATH. Open PowerShell and run `git --version` to check that Git is available. The installed app includes its Electron runtime and SQLite module, so a separate Node.js installation is only needed to build from source.

1. Run `Git-Tracker-Setup-2.1.1.exe` and open **Git Tracker** from the Start menu. If you have the source checkout, see [Build from source](#build-from-source) to produce the installer.
2. Open **Settings → Tracking → Add folders**. Select a repository directly or choose a parent folder that contains several projects. You can add folders from multiple drives.
3. Choose **Save & scan** and expand **Saved repositories** to check what Git Tracker found. Hidden directories and common dependency and build directories such as `node_modules` and `dist` are skipped.
4. Close Settings and select **Run Tracker Now**. Use **Commits per day** or **Daily total edits** to see the result. A fresh profile starts collecting from the day you add each folder.

Removing a folder stops future tracking for repositories that are no longer covered by a selected folder. Their recorded activity stays in the dashboard.

## How tracking works

Git Tracker reads non-merge commits on the currently checked-out branch, including its ancestors. It groups them by Git’s **committer date in your local time zone**. The date you run the tracker or clone the repository does not change the dates in Git.

For example, if you add a project on Monday afternoon and run the tracker at 4 PM, it can count Monday’s 10 AM commit. A Sunday commit falls before that folder’s tracking start date. If you miss Tuesday’s scan and run on Wednesday, any recovered Tuesday commits appear under Tuesday. Edits that are still staged or uncommitted begin counting once they are included in a commit Git Tracker can see.

### Run once a day or on demand

The Windows installer sets up one daily Task Scheduler job, at **11 PM local time** by default. The dashboard can be closed. The job uses your signed-in Windows session, and Windows can run a missed job when the session becomes available again.

- To change the time or turn the job off, open **Settings → Tracking → Daily tracking**, change **Run automatically** or **Local time**, then click **Save schedule**.
- **Run Tracker Now** works independently of the schedule. Running again can pick up later commits and recompute the affected daily totals without adding duplicates.
- A missed scan can recover activity within the tracked period from the local Git history. Repositories on an unavailable drive can be read again once the drive is accessible.

## Read the dashboard

**Daily total edits** and **Commits per day** start at your first tracked date if it falls within the selected range. With two days of history, those two dates fill the chart. After tracking begins, missing days stay visible as gaps and recorded days with no activity show zero.

| View | What it shows and how to use it |
| --- | --- |
| **Daily total edits** | Defaults to the last **30 days**. Choose **50 days**, **3 months**, **6 months**, or **1 year** for a wider view. Toggle added lines, deleted lines, total edits, or the 7- and 30-day moving averages independently. |
| **Commits per day** | Shows counts for the last 30 days. Hover over a point for the exact date and count. |
| **Cumulative net lines** | Adds each day’s net change to the running total. The curve can fall on days with more deletions than additions. Select a shield to open the corresponding achievement and see its earned date. [Preview achievement markers](screenshots/phase-16/net.png) |
| **Contribution calendar** | Shows a year as monthly grids, with red through yellow indicating increasing total edits. Search for a repository by name to filter the calendar. [Preview the calendar](screenshots/phase-16/calendar.png) |
| **Repository contributions** | Compares each repository’s share of edits over the **Last 30 Days** and **Last Year**. Hover for exact counts and percentages. Select **Others** to expand the grouped repositories. [Preview the comparison](screenshots/phase-16/repositories.png) |
| **Run duration and status** | Shows the last 30 tracker runs. Circles indicate success and triangles indicate failure. Hover for the recorded time, duration and repository count. [Preview run details](screenshots/phase-16/failed-run.png) |
| **Full History** | Opens in a separate window and defaults to **All Time**. Switch to **6 months**, **1 year**, or **2 years**. Long ranges show a simplified overview that keeps peaks and troughs. Zoom in for daily detail, drag to pan, or use **Reset zoom** to return to the selected range. [Preview a zoomed view](screenshots/phase-14/zoom.png) |

### What the numbers mean

- **Total edits** adds insertions and deletions. Adding 120 lines and deleting 40 counts as **160 edits**.
- **Net lines** subtracts deletions from insertions. The same change contributes **+80 net lines** to the cumulative chart and its achievement milestones.
- **Streaks** count consecutive calendar days with recorded line edits. A day with a recorded zero breaks a streak. An untracked gap has unknown activity, and a pending day may leave the current streak showing through yesterday.
- **Moving averages** use total edits over the previous 7 or 30 calendar days including the charted day. Each day in that window needs a tracking record. A recorded zero counts in the average, while an untracked day leaves a gap.

## Backup and recovery

Git Tracker keeps the working SQLite database in `%APPDATA%\Git Tracker\data`. No Git Tracker account is required. Encrypted snapshots contain recorded activity, repository settings and achievements. Your project source files have their own Git history and backup workflow.

### Set up a backup

1. Set up Google Drive for desktop and create a private backup folder in My Drive.
2. Open **Settings → Backup & recovery → Choose folder** and select that folder.
3. Select **Back up now** for a first snapshot. To back up with each daily run, enable **Back up with the daily Windows task** and keep the task enabled in **Tracking**.
4. Check **Last verified folder copy** in Git Tracker, then check Google Drive for desktop for upload status. If the sync folder is unavailable, Git Tracker keeps the encrypted copy locally and retries pending copies on a later backup.
5. Select **Export recovery key** and store the `.gtkey` file in private offline storage. Keep it separate from the encrypted `.gtbackup` files.

Git Tracker keeps up to 30 daily snapshots for the current key in the active destination. Manual snapshots stay until you remove them. [Backup behavior and retention](PHASE_5_Report.md)

### Restore on this PC or move to another PC

1. Make the encrypted `.gtbackup` file available locally and select **Settings → Backup & recovery → Restore backup**.
2. If prompted, choose the exported `.gtkey` from the installation that created the backup. The original Windows profile can usually unlock its backups with its Windows-protected key.
3. Review the snapshot date, repository count and badge count. On confirmation, Git Tracker saves an encrypted rollback copy of the current data before applying the restore.
4. On a new PC, check that the restored repository paths exist and update them if needed. Set the daily schedule and backup destination for that PC, and export its recovery key for future backups.

## Troubleshooting

| What you see | What to check |
| --- | --- |
| **Run Tracker Now** is disabled or the dashboard is empty | Confirm Git is on PATH and **Saved repositories** lists the projects you intended to track. Run the tracker after committing a change within the tracked period. |
| A commit is missing | Check whether it is reachable from the checked-out branch and inspect its committer date with `git log -1 --format=%cI <commit>`. Check that the repository was selected on that date or earlier. |
| The daily run did not happen | Check **Run automatically** and the local time in Settings. Make sure you have signed in to Windows and that any selected drives are accessible. |
| The backup is waiting to copy or is missing from Drive | Confirm the configured sync folder is available and check Google Drive for desktop. **Last verified folder copy** confirms the app’s copy step. Drive reports online upload status. |

## Build from source

Use **Windows x64**, **Node.js 24**, npm and Git. From the repository root, install the pinned packaging dependencies, build the installer and verify it.

```powershell
npm ci --prefix packaging --ignore-scripts
npm run dist:win
node packaging/verify.cjs
```

The build creates `dist/Git-Tracker-Setup-2.1.1.exe`. It is unsigned, so Windows may show an unknown-publisher prompt. The verifier checks the packaged sources, native SQLite module, supplied icon and exclusion of local app data. [2.1.0 release and verification report](PHASE_17_Report.md)

The tracker, database, backup code and Windows scheduling live under [`tracker/`](tracker/). The Electron windows and charts are under [`tracker/electron/`](tracker/electron/), and the Windows installer configuration is under [`packaging/`](packaging/). The app uses Electron, Node.js, Chart.js, SQLite through `better-sqlite3`, and Windows Task Scheduler.

## Credits

I built Git Tracker to see my own coding progress and learn how to build a complete desktop app with Electron. — **Moditha Piyumal**, also known as **Elpitiya Sworn Translator**, a freelance developer from Sri Lanka.
