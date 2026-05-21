# Food Journal Tracker

A React Native (Expo) app for keeping a private visual journal of what you eat.
You register, log in, and from there you can snap a photo of your meal (or pick
one from the gallery), tag it with a category, write a short note about it, and
browse or search everything you've logged. All of it lives locally on the device
in SQLite via `expo-sqlite`.

This repo is a fixed-up and extended version of a starter project. The full
write-up of the bugs I found, how I fixed them, and what I added on top is in
[`REPORT.md`](./REPORT.md).

## What it does

The core flow the brief asks for:

- Register, log in, and log out.
- Take a photo with the device camera, or pick one from the photo library.
- Add a description to the photo.
- Scroll through every entry you've saved, newest first.
- Filter by meal category (Breakfast / Lunch / Dinner / Snacks).
- Edit or delete an entry by swiping it.

On top of that I added:

- Passwords are hashed with SHA-256 (`expo-crypto`) instead of being stored
  plaintext, and emails are normalised so case doesn't break login.
- The category filter is a row of chips with per-category counts
  (e.g. `Lunch (3)`) instead of a plain dropdown.
- Free-text search across descriptions, which combines with the category filter.
- Pull-to-refresh on the list.
- A "Saving…" state on the save button so a double-tap can't create two entries.
- The logged-in email and total entry count are shown at the top of the home
  screen.
- Every database mutation includes `WHERE userId = ?`, so a row id alone can
  never be used to touch another user's data.

## Tech stack

- Expo SDK 52 (`expo` ~52.0.46)
- React Native 0.76.9 with the new architecture enabled
- `expo-sqlite` ~15.1.4 (the async API — `getAllAsync` / `getFirstAsync` /
  `runAsync`)
- `expo-camera` ^16.0.18 (`CameraView` + `useCameraPermissions`)
- `expo-image-picker` ^16.0.6
- `expo-crypto` ~14.0.2 (password hashing)
- React Navigation v7 stack navigator + `react-native-gesture-handler`
- `react-native-swipe-list-view` for the swipe-to-edit/delete row
- `@react-native-picker/picker` for the in-form category selector

## Project layout

```
App.js                         navigation root, DB bootstrap, retry UI
index.js                       Expo entry point
components/
  auth/authScreen.js           login / register screen
  database/database.js         expo-sqlite wrapper (initDatabase, getAll, getFirst, run)
screens/
  homeScreen.js                main journal UI (capture, save, list, filter, search, edit, delete)
assets/                        app icons and splash screen
```

## Running it

You'll need Node 18+, npm, and either a physical phone with Expo Go installed or
an iOS simulator / Android emulator.

```bash
npm install
npm start
```

Then scan the QR with Expo Go, or hit `i` for iOS simulator or `a` for Android
emulator in the terminal where Expo started.

A note on the camera: it only really works on a physical device (simulators
either don't have a camera or just show a black screen). The gallery picker
works everywhere, so you can still exercise the full flow without a phone.

## Database schema

Two tables get created in `FoodJournal.db` on first launch:

```sql
CREATE TABLE users (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  email TEXT UNIQUE NOT NULL,
  password TEXT NOT NULL
);

CREATE TABLE journals (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  userId INTEGER NOT NULL,
  image TEXT NOT NULL,
  description TEXT NOT NULL,
  date TEXT NOT NULL,
  category TEXT NOT NULL,
  FOREIGN KEY(userId) REFERENCES users(id) ON DELETE CASCADE
);
```

`image` is the local file URI returned by the camera or image picker — the
actual photo isn't duplicated into the database.

## Verifying the build

```bash
npx expo export --platform ios --output-dir /tmp/fj-bundle-check
```

That forces a full Metro bundle and is the quickest way to confirm nothing is
broken at import time. `npx expo-doctor` also passes 14/17 checks; the remaining
three are minor SDK version drift and a maintenance warning on
`react-native-swipe-list-view` (it still works fine).
