
# ONE TAKE — Persistent Storage

## Why IndexedDB?

Previously, recordings were stored using temporary browser object URLs.
Refreshing the browser destroyed the recordings because the actual media
was not stored permanently.

IndexedDB allows ONE TAKE to store recording Blobs and project metadata
locally in the browser.

## Storage structure

### projects
Stores:
- Project name
- Track names and instruments
- Take IDs and recording timestamps
- Active take selection
- Audio/video composition settings
- Selected recording track
- Backing track selections

### takes
Stores:
- Take ID
- Actual recording Blob

## Why don't we store URLs?

An object URL is a temporary browser reference to a Blob.
It is not the actual recording and cannot reliably be reused after
reopening the browser.

Instead:
1. Save the Blob in IndexedDB.
2. Retrieve the Blob when reopening the project.
3. Generate a fresh object URL using URL.createObjectURL().

## Data flow

Recording -> Blob -> IndexedDB -> Project metadata

On reopening:

Project metadata -> Take IDs -> Retrieve Blobs -> Generate URLs -> Restore UI

## Current limitations

- Only one project is saved (the current session).
- Data stays in this browser on this device.
- Clearing browser site data can erase recordings.
- Exporting the final video is not implemented yet.
