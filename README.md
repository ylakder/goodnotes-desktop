# Goodnotes Desktop 1.0.0

Goodnotes is an offline-first Windows desktop note-taking and PDF annotation app built with React, TypeScript, Vite and Electron. Core notebook and PDF workflows do not require an account or cloud database.

## Development

```bash
npm install
npm run dev:electron
```

## Build a Windows installer locally

```bash
npm install
npm run release:win
```

The installer is written to `release/`. This command builds an x64 NSIS installer.

## Automatic updates

The installed app checks for updates after launch and periodically, and Settings includes a manual check. Releases are built and published by GitHub Actions when a matching `vX.Y.Z` tag is pushed. See [docs/RELEASING.md](docs/RELEASING.md).

## Local data safety

Notebook library, trash, page content, handwriting, PDF bytes, covers, reading positions and preferences are stored locally. Do not clear the app's site data or delete its IndexedDB database. The installer is configured not to delete user data on uninstall. Back up the complete Goodnotes user-data directory before reinstalling Windows or moving to another computer; see [docs/OFFLINE_STORAGE.md](docs/OFFLINE_STORAGE.md).
