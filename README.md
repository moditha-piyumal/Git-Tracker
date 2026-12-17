# Git Tracker

Git Tracker is a Windows desktop app that turns Git commits into a personal coding journal. It tracks commits and lines added or deleted across the repositories you choose, then shows your progress in a local dashboard. Version **2.1.0** uses Electron, Chart.js and SQLite.

![Git Tracker dashboard showing daily edits and moving averages with sample data](screenshots/phase-16/edits.png)

## What you can see

- **Daily activity** shows total edits, commits, 7- and 30-day moving averages, current and longest streaks, and recent tracker runs.
- **Cumulative net lines** shows additions minus deletions over time. Select an achievement marker to see when you earned it.
- **Contribution calendar** shows total edits by day and has a searchable repository filter. [Preview the calendar](screenshots/phase-16/calendar.png)
- **Repository contributions** compares the last 30 days with the last year. Select **Others** to see the repositories grouped into its slice. [Preview the comparison](screenshots/phase-16/repositories.png)
- **Full History** lets you zoom and pan through 6 months, 1 year, 2 years or All Time. [Preview a zoomed view](screenshots/phase-14/zoom.png)

The screenshots use sample data.

## Set up tracking

1. Install Git for Windows and make sure `git --version` works in PowerShell.
2. Run `Git-Tracker-Setup-2.1.0.exe` and open **Git Tracker** from the Start menu. If you have a source checkout, follow the build steps below to produce the installer.
3. In **Settings → Tracking**, choose **Add folders**, select one or more project folders, then choose **Save & scan**.
4. Choose **Run Tracker Now** to collect activity immediately. Use **Settings** to change the daily tracking time.

Tracking starts on the local calendar day you add a folder. Git Tracker counts committed changes from that date onward. Windows Task Scheduler runs it once per day at **11 PM local time** by default, with missed-start recovery. The dashboard can be closed, and the task uses your signed-in Windows session.

## Back up and recover

Git Tracker stores its SQLite database under `%APPDATA%\Git Tracker` and runs without a Git Tracker account. Online backup is optional. In **Settings → Backup & recovery**, choose a private sync folder such as one managed by Google Drive for desktop. Turn on automatic backups or select **Back up now**. Git Tracker encrypts the backup before copying it into the folder, and the desktop sync client uploads it.

Use **Export recovery key** and keep the `.gtkey` file in private offline storage, separate from the backups. To restore, choose **Restore backup** and select a `.gtbackup` file. A new PC needs the exported key from the original installation. [Backup and recovery details](PHASE_5_Report.md)

## Build the Windows installer

On Windows x64 with Node.js 24 and npm, run these commands from the repository root.

```powershell
npm ci --prefix packaging --ignore-scripts
npm run dist:win
node packaging/verify.cjs
```

The build writes `dist/Git-Tracker-Setup-2.1.0.exe`. The installer is unsigned, so Windows may show an unknown-publisher warning. The verifier checks the packaged files, native SQLite module and icon. [Release verification](PHASE_17_Report.md)

## Credits

Git Tracker is built by **Moditha Piyumal**, also known as **Elpitiya Sworn Translator**, a freelance developer from Sri Lanka. I started it to see my own coding progress and learn how to build a complete desktop app with Electron.
