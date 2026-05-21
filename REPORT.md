# Food Journal — Error Report and Reflection

This is the report for the Food Journal assignment. It covers how I went about finding
the bugs in the starter project, the fix I applied for each one, the features I added on
top, and what I took away from the whole thing.

## How I went about it

I started by reading every source file end to end — there are only four, so this was
quick: `App.js`, `components/auth/authScreen.js`, `components/database/database.js`,
and `screens/homeScreen.js`. Then I ran `npm install`, `npx expo-doctor` and
`npx expo export --platform ios` before booting the app on a device. The reason for
that order is that `expo-doctor` catches dependency mismatches in seconds, and the
`expo export` step forces Metro to bundle the entire app, which surfaces any compile
errors or unresolved imports without me needing a phone in front of me.

A bunch of the bugs only show up at runtime though, so once the static checks were
green I went back through each screen and traced what would actually happen when a
user tapped each button, cross-checking against the docs for the SDK versions pinned
in `package.json`. That's where most of the issues showed up.

## Bugs I found and what I did about them

### 1. The database layer was written for the wrong `expo-sqlite` version

The starter wrote queries like this:

```js
await db.withTransactionAsync(async (tx) => {
  return await tx.execAsync(query, params);
});
```

This is wrong in `expo-sqlite` v15 for three reasons. First, the callback to
`withTransactionAsync` doesn't get a `tx` argument — it's just `() => {}`, so `tx`
is `undefined`. Second, `execAsync` is meant for raw SQL with no parameters; it
silently ignores the second argument. Third, anything with bind params has to go
through `runAsync`, `getAllAsync` or `getFirstAsync`.

The fix was to throw out the old wrapper and rewrite `database.js` to expose three
small helpers — `getAll`, `getFirst` and `run` — that map directly to the v15 API.
Table creation stayed on `execAsync` because it doesn't need params.

### 2. The callers expected a result shape that doesn't exist anymore

Even if (1) had worked, the consumers would still have crashed. `authScreen.js`
reached for `result.rows.length` and `result.insertId`; `homeScreen.js` reached for
`result.rows._array`. Those are the old WebSQL shapes — the new async API just
returns an array of rows for selects, and `{ lastInsertRowId, changes }` for
inserts/updates. I updated every caller to match.

### 3. `expo-camera` v16 doesn't export `Camera` anymore

The starter does `import { Camera } from 'expo-camera'` and uses `<Camera ref=... />`
plus `Camera.requestCameraPermissionsAsync()`. In v14 the component was renamed to
`CameraView` and permissions moved to a `useCameraPermissions` hook. The old code
would have rendered nothing and crashed on the permission call.

Fix: switched to `CameraView` + `useCameraPermissions`, and moved the camera ref
from `useState` into `useRef` (no reason for it to trigger a re-render).

### 4. `Button` was used in `homeScreen.js` without being imported

Just a missed import — would have thrown a `ReferenceError` the first time the
camera modal opened or the permission-denied branch rendered. Added `Button` to
the `react-native` import list.

### 5. The same state controlled two unrelated UI elements

This was the one logic bug I genuinely had to think about. There was a single
`category` state shared by the new-entry picker *and* the list filter. So if you
picked "Lunch" in the filter to look at your lunch entries, the next time you saved
a new entry it would default to "Lunch" too — even if you were actually logging
dinner. The default value was also "All", which isn't a real category at all.

I split it into two pieces of state: `entryCategory` (one of Breakfast / Lunch /
Dinner / Snacks, default Breakfast) and `filterCategory` (those four plus "All",
default "All"). Easy fix once I noticed it, but it took a minute of reading to
spot.

### 6. Stack navigator was missing its `react-native-gesture-handler` peer

`expo-doctor` caught this. Without it the stack navigator works inside Expo Go but
crashes in a standalone build. Fix: `npx expo install react-native-gesture-handler`
and `import 'react-native-gesture-handler'` as the very first line of `App.js`
(React Navigation's docs are pretty insistent about that import order).

### 7. There was no logout, and login didn't reset the stack

The brief explicitly asks for logout, which wasn't there. On top of that the
original used `navigation.navigate('Home', ...)` after a successful login, which
leaves the Auth screen sitting underneath in the stack — so a user could swipe back
to the login form while still authenticated. I changed both auth flows to call
`navigation.reset(...)` so the stack is replaced, added a Logout button to the
header on Home that also resets back to Auth, and disabled the back gesture on Home
so there's no way to swipe back to Auth while signed in.

### 8. Passwords were stored as plaintext and emails were case-sensitive

Passwords going straight into SQLite is an obvious problem. I added `expo-crypto`
and hashed passwords with SHA-256 at registration time; login just hashes the
attempt and compares. I also lower-cased and trimmed emails everywhere they touch
the DB so that `User@Example.com` and `user@example.com` are the same account.

One honest caveat: a single unsalted SHA-256 isn't a *good* password hash. It's
fast and vulnerable to rainbow tables. The right answer is Argon2id or scrypt, but
`expo-crypto` doesn't expose a KDF, and adding a native crypto module felt out of
scope. The code is one swap away from a stronger scheme.

### 9. Mutations weren't scoped to the logged-in user

The `DELETE` and `UPDATE` statements only filtered by row id. In practice the UI
never showed you another user's rows, so nothing was leaking — but the DB layer
was trusting the UI to enforce that, which feels backwards. I added `AND userId = ?`
to every mutation so the guarantee holds at the database level.

### 10. `react-native-sqlite-storage` was a dead dependency

It was in `package.json` but never imported anywhere. `expo-doctor` complained
about it being unmaintained and untested on the new architecture, which was a red
herring because we weren't using it. Removed.

### 11. Deprecated `ImagePicker.MediaTypeOptions`

`expo-image-picker` v16 logs a deprecation warning for `MediaTypeOptions.Images`
and wants the array form `['images']` instead. One-line change.

### 12. `loadJournals` was rebuilt on every render

A small thing — the function was redeclared every render, so any `useEffect` that
depended on it would loop. Wrapped it in `useCallback(..., [userId])`.

## Features I added on top

The brief required register / login / logout, camera capture, description, swipe
browsing, category filter, file picker, edit and delete. All of those are in.
Beyond that I added:

- **Password hashing** with SHA-256 via `expo-crypto` (see caveat in §8).
- **Email normalisation** so case doesn't matter and accidental whitespace doesn't
  block login.
- **Per-category counts on the filter chips** — instead of a plain dropdown,
  filtering is a row of chips that show how many entries are in each category
  (`Lunch (3)`). It's easier to scan than a dropdown.
- **Description search** combined with the category filter, so larger journals
  stay usable.
- **Pull-to-refresh** on the journal list because it's a mobile UI and people
  expect it.
- **A "Saving…" state** on the save button to stop double submissions if someone
  taps twice.
- **The logged-in email and a total-entries badge** at the top of the home
  screen — small thing but it makes the logout button feel less abrupt and shows
  which account you're on.
- **User-scoped mutations** (already mentioned in §9) — defence in depth.

## How I verified it

- `npx expo-doctor` finishes with 14/17 checks passing. The remaining three are
  cosmetic SDK-version drift and a maintenance warning on
  `react-native-swipe-list-view` (still works fine, replacing it would be
  disproportionate).
- `npx expo export --platform ios --output-dir /tmp/fj-bundle-check` bundles
  cleanly — 901 modules, no errors.
- I walked through each flow in the code: register, login, render home, take a
  photo, save, filter, search, edit an entry, delete, log out, log back in.

## What I learned

The most useful thing I picked up from this assignment had nothing to do with the
features I added at the end. It was the debugging loop — read someone else's code,
guess why it would break, check that guess against the actual docs for the version
they're using, then make the smallest change that fixes it. I did that loop maybe
twelve times in a row and a lot of "maintenance work" in real codebases is
probably exactly that.

A few specific things stuck with me:

The `expo-sqlite` bug was the one that taught me the most. Both the old and the
new API export `execAsync` and `withTransactionAsync`, so nothing complained at
import time, nothing complained at bundle time, the code just silently didn't bind
parameters. That's the kind of bug you don't catch by trusting that the build
passed — you only catch it by reading the changelog. I'll be more paranoid about
major version bumps from now on.

`expo-doctor` is one of those tools I would have ignored if I weren't forced to
run it. It caught the missing `gesture-handler` peer in about three seconds. Worth
running before you spend an hour staring at a crash log.

The category-conflation bug taught me that if a piece of state ends up with a
default value that's only valid in one of its uses (the `'All'` filter value
sitting in the new-entry picker), it's probably doing two jobs and should be two
variables. That's the kind of thing that's invisible until you actually try to use
the app.

I also learned to push security checks into the database layer rather than relying
on the UI to filter things correctly. The mutations originally only matched by row
id, and the only reason that didn't leak across users was that the UI happened to
hide other users' rows. That's not a guarantee — that's luck. Adding
`AND userId = ?` to every mutation took five minutes and now the guarantee is real.

On the navigation side, I hadn't really thought of "logged in" as a constraint on
the navigation stack before. The starter would let you swipe back to the login
form while still authenticated, which felt wrong but I had to think about *why*.
Resetting the stack on login and disabling the back gesture on Home is the kind of
thing I'd probably miss again if I weren't writing it down.

Last thing — the report itself was harder to write than I expected, because once
you've fixed a bug it's easy to skip past *why* it was a bug. Writing it out
forced me to be honest about which fixes were proper fixes and which were
band-aids (the password hashing is the obvious one — SHA-256 isn't really enough
and saying so in writing made me actually think about what a real fix would look
like).

## Files I changed

- `App.js` — gesture-handler import added, auth screen header hidden, back gesture
  disabled on Home, cleaner DB-init error/retry UI.
- `components/auth/authScreen.js` — full rewrite. Uses the new DB helpers, hashes
  passwords, normalises emails, resets the navigation stack on success.
- `components/database/database.js` — full rewrite against the `expo-sqlite` v15
  async API.
- `screens/homeScreen.js` — full rewrite: `CameraView` migration, `Button` import,
  state split, logout button, search input, chip filter with counts,
  pull-to-refresh, user-scoped mutations, "saving…" guard.
- `package.json` — removed `react-native-sqlite-storage`, added
  `react-native-gesture-handler` and `expo-crypto`.
- `README.md`, `REPORT.md` — added.
