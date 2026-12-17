# Phase 3 — Repository folders

Open **Settings** from the dashboard and choose **Add folders**. Use Ctrl to
select multiple folders in the same location, or repeat **Add folders** for
locations on different drives. Review the paths and choose **Save & scan**.
Expand the active repository count to inspect the results.

## What gets saved

The folder list lives in the per-user SQLite settings table under
`scan_folders`. Saving discovers repositories without recording commits or
importing earlier activity. **Scan now** repeats discovery. Each tracker run
also refreshes discovery before collecting activity. No timer or scheduled
task was added or edited.

- A selected directory can itself be a repository. Discovery checks for
  `.git` directories and files, including worktree and submodule markers.
- Overlapping folders count a given repository path once. Separate checkouts
  at different paths are separate repositories.
- The scanner skips dot-prefixed subfolders, directory links, junctions,
  common build outputs and dependency directories such as `node_modules`.
- Inaccessible locations appear in the scan results. Their selections stay
  saved. A later successful scan can reactivate their repositories.
- Removing a folder stops tracking repositories no longer covered by another
  selection. Removing all folders pauses tracking. Files, repository IDs and
  recorded activity stay intact.
- Closing before saving discards pending changes. Canceling a scan before its
  database transaction leaves the previous selection in place.

## Verification

The Node 20 storage and folder tests passed. The folder tests also passed
under Electron's Node runtime. Tests used isolated profiles and temporary
Git repositories, including overlapping roots and same-named repositories
in different directories. They verified rescan, persistence, removed-folder
history, cancellation and unavailable paths.

The Electron window test used a simulated native picker response. It checked
the dashboard button, cancel, multi-selection, saving, reopening, removal
and automatic dashboard updates. The Windows picker itself was not operated.
The real profile was left unconfigured. All original legacy file hashes
and the Phase 1 archive checksums matched.
