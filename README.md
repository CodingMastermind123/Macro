# Macro
Free, fully optimized calorie tracking app

An iPhone app built with React Native and Expo. The phases and their gates are in `PLAN.md`.

Current state: Phases 1 (core logging) and 2 (goals, targets and weight) are written and tested on Linux. **Gates 1 and 2 are not yet passed**: neither has been built or used on the iPhone. Phase 0 (HealthKit signing and numbers) is complete, as reported by the owner.

## What it does

- Log food by manual entry. Search, barcode and photo come in later phases.
- See the day's calories, protein, carbs and fat, and browse earlier days.
- Log a recent food again with "+", keeping the amount. Tap an entry to change its amount, or swipe it left to delete it.
- Keep foods in "My foods". Swipe one left to remove it.
- Log your weight under Weight, one entry a day. It shows the 7-day average, the weekly change and the distance to your goal.
- Set a goal under Goal to get daily calorie, protein, carb and fat targets. It shows how the number was reached and the estimated goal date, and lets you type calories by hand instead.
- Export a backup, restore it, or export the log as CSV, under Settings.

## Setup

Needs Node `^22.13`, `^24.3` or `>=26`.

```bash
npm install
```

```bash
npm run check
```

`check` runs the typecheck, lint and tests, and works on any machine.

The Health diagnostic link appears only in development builds.

## Running on the iPhone

Needs a Mac with Xcode. Expo Go cannot run this app.

1. Add your Apple ID in Xcode under Settings → Accounts.
2. Connect the iPhone and turn on Developer Mode (Settings → Privacy & Security → Developer Mode).
3. Build and run:

```bash
npx expo run:ios --device
```

4. If signing needs a team, open `ios/*.xcworkspace`, select the target, then Signing & Capabilities, and choose your Personal Team. Save its Team ID as `expo.ios.appleTeamId` in `app.json`, because `ios/` is generated and can be overwritten.
5. If iOS blocks the app, trust the developer under Settings → General → VPN & Device Management.
6. Allow every Health category when asked.

If the build fails with `Sandbox: bash deny file-write-create … ip.txt`, set **User Script Sandboxing** to **No** in the Macro target's Build Settings, and decline Xcode's offer to update to recommended settings.

A normal build loads its code from the Mac: keep `npx expo start` running, with both devices on the same Wi-Fi.

### Release build

A Release build runs without the Mac:

```bash
npx expo run:ios --device --configuration Release
```

With a free Apple ID the app expires after 7 days. Install again **over** the existing app, with the same bundle identifier and team. Do not delete it first, because that deletes its data. An app that will not open after a week has expired, not lost its data.

## Targets

Targets use the Mifflin-St Jeor formula times an activity factor that already includes exercise, so workouts are never added on top. A target applies from the day it is set, and earlier days keep what they had. It does not change by itself as your weight changes: save the goal again to recalculate. These are estimates, and the weight trend has the final say.

## Backup

The data exists only on the phone. Once a week, before reinstalling, open Settings → **Export backup** and save the file to Files or iCloud Drive.

**Restore from backup** replaces everything in the app with the file. A backup from an older version is accepted, and one from a newer version is refused. The CSV export is for spreadsheets and cannot be restored.

### Patched dependency

`patches/` holds a fix for `expo-modules-jsi`, which does not compile with Xcode 26.2 or newer ([expo/expo#52754](https://github.com/expo/expo/issues/52754)). `npm install` applies it. When upgrading Expo, check whether the fix has shipped, and delete the patch if it has.
