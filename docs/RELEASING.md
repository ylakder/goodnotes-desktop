# Windows release and automatic updates

## First release

1. Keep the GitHub repository public: `ylakder/goodnotes-desktop`.
2. Confirm `package.json` version is `1.0.0`.
3. Push the complete source tree to the `main` branch.
4. Create and push the version tag:

   ```powershell
   git tag v1.0.0
   git push origin v1.0.0
   ```

5. GitHub Actions builds the x64 NSIS installer and publishes it as a GitHub Release. The expected installer name is `Goodnotes-Setup-1.0.0-x64.exe`.
6. Download the installer from the Release page and test installation, restart, and existing local notebooks/PDFs before distributing it.

## Later updates

1. Increase `version` in `package.json` (for example `1.0.1`).
2. Commit and push the change to `main`.
3. Create and push the matching tag (`v1.0.1`).
4. GitHub Actions publishes the new installer and update metadata. Installed copies check on launch and every six hours; users can also check manually in Settings. A downloaded update installs when the user chooses Restart to update, or when the app next exits.

## Important safeguards

- Never commit `node_modules`, `dist`, `release`, `.env` files, credentials, PDFs, notebooks, or user-data backups.
- Do not change the Electron app ID or the local server origin (`http://127.0.0.1:5173`) between releases. The app's local IndexedDB data depends on its persistent profile/origin.
- The NSIS installer is per-user and does not delete app data when uninstalled. Do not add any cleanup that removes Electron's `userData` directory.
- Public GitHub Releases are required for this unauthenticated updater setup. Do not embed a personal access token in the application.
- Code signing is not configured. Windows SmartScreen may show an unrecognized-app warning until a trusted signing certificate is configured and the app builds reputation.
- Test an upgrade over an installed copy containing sample notebooks and PDFs. Confirm that the library, drawings, reading positions, and custom covers remain intact.

## Publish source from Windows

Extract the prepared source archive into your project directory, preserving a backup first. Open PowerShell in the extracted Goodnotes folder (the folder containing `package.json`) and run:

```powershell
Set-ExecutionPolicy -Scope Process Bypass
.\PUBLISH_TO_GITHUB.ps1
```

Review the staged files carefully. The script asks you to type `PUBLISH` before it commits and pushes. It will not overwrite an existing `origin` URL that points somewhere else.
