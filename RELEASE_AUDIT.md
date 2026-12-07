# Goodnotes 1.0.0 — Release audit

## Changes made during the final audit

- Fixed a critical migration issue: the previous offline adapter re-imported the unchanged browser `localStorage` snapshot on every launch, potentially overwriting newer IndexedDB data. Migration now runs once, prefers existing IndexedDB records, and commits its marker atomically with imported records.
- Added a pending-write queue and an Electron close handshake. On a normal close, Goodnotes flushes pending IndexedDB writes before the window is allowed to close. If flushing fails, the user is asked whether to keep the app open or close anyway.
- Fixed the development-to-production storage-origin mismatch: packaged builds now serve the Vite output from a loopback-only HTTP server on the same `127.0.0.1:5173` origin used in development. This prevents a separate empty IndexedDB library after installing the packaged app. The local server validates the Host header, rejects non-GET/HEAD requests, blocks path traversal, and sends a restrictive Content Security Policy.
- Removed demo notebooks from the first-run experience. A new installation now starts with an empty library rather than fictitious sample documents.
- Removed the unused duplicate editor and unused Vite starter assets from `src/assets`.
- Updated application metadata to version `1.0.0`.

## Checks performed in this environment

- `tsc -b`: passed.
- `node --check electron/main.cjs`: passed.
- `node --check electron/preload.cjs`: passed.
- `package.json` and `package-lock.json` JSON parsing: passed.
- Source review: checked offline migration, PDF byte persistence, cover-image persistence, trash restoration and permanent deletion paths, startup initialization, and Electron IPC close handling.

## Not verified here

- Vite production build: the supplied dependency archive contains Windows native binaries only; the Linux Rolldown binding is absent in this environment.
- Oxlint: the Linux native Oxlint binding is absent in this environment.
- Actual Electron runtime and stylus/tablet input: requires a Windows machine and the user's Wacom device.
- PDF import, large-PDF performance, app restart persistence, cover editing, trash restore, and dark-mode visual QA: require manual end-to-end testing on Windows.

## Remaining release blockers

1. Add and test a Windows installer target (for example, NSIS via electron-builder or Electron Forge). This project currently has development and Vite build scripts, but no verified Windows packaging workflow.
2. Test a clean Windows install, app update over an existing install, uninstall/reinstall without deleting user data, and launch without network access.
3. Test a real data migration from the user's existing installation before deleting or replacing any old app data. Keep a backup during this test.
4. Add an in-app database backup/export and restore/import workflow before claiming user data can be moved safely between PCs.
5. Perform a full Wacom pen regression test, including pressure, eraser, undo/redo, page switching, zoom, laser pointer, and app close while autosave is pending.

Do not describe this source tree as a production-ready installer until the remaining Windows checks pass.
