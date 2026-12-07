# Offline storage and recovery

Goodnotes opens directly into the local library. There is no account gate, sign-in screen, Supabase client, OAuth callback handler, or cloud sync requirement.

## Database layout

The IndexedDB database `goodnotes-pdf-db` contains three stores:

- `app-data`: notebook library, trash, notebook pages, handwriting strokes, page templates, settings, and PDF reading positions.
- `pdfs`: imported PDF bytes.
- `cover-images`: custom PDF cover images.

Legacy browser key/value data is imported once into `app-data`. The migration marker is committed atomically with the import, and existing IndexedDB records win over old localStorage values. The previous browser storage snapshot is left untouched as a safety copy; it is not used as the live database after migration.

Existing synchronous storage calls use an in-memory compatibility layer backed by IndexedDB. Writes are queued and retried if a transaction fails. On a normal Electron window close, pending writes are flushed before the app exits.

## Stable app origin

Both development and packaged Electron builds use `http://127.0.0.1:5173`. In a packaged build, Electron starts a loopback-only static server for the compiled files. Keeping the same origin is important because IndexedDB is scoped to the origin; it allows the packaged app to see the local library created during development.

## Trash behavior

Moving an item to Trash is a soft delete. Its ID and associated page data, drawings, PDF bytes, cover image, and reading position are retained. Restore puts the same item ID back into the library, preserving those links. Permanent deletion is a separate explicit action.

## Backup

Close Goodnotes before backing up its complete Electron user-data directory. On Windows, the default location is under `%APPDATA%\goodnotes`. Back up the entire directory, not only one database file. A tested in-app export/import workflow is still needed for convenient transfer to another computer.

## First launch after update

Keep the application open until the library appears. The first launch may take longer while legacy data is migrated. Do not clear app data, browser storage, or IndexedDB during this process.
