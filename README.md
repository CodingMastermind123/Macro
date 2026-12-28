# Macro
Free, fully optimized calorie tracking app

An iPhone app built with React Native and Expo. The phases and their gates are in `PLAN.md`. Current state: Phase 0, a HealthKit diagnostic. Gate 0 result (reported by the owner): the app signs and runs on the iPhone, and the Health numbers match Apple's apps. The Release build also opens offline without the Mac, so Phase 0 is complete. There is no food logging yet.

## Setup

Needs Node `^22.13`, `^24.3` or `>=26`.

```bash
npm install
```

```bash
npm run check
```

`check` runs the typecheck, lint and tests, and works on any machine.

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

With a free Apple ID the app expires after 7 days. Install again **over** the existing app. Do not delete it first, because that deletes its data.

### Patched dependency

`patches/` holds a fix for `expo-modules-jsi`, which does not compile with Xcode 26.2 or newer ([expo/expo#52754](https://github.com/expo/expo/issues/52754)). `npm install` applies it. When upgrading Expo, check whether the fix has shipped, and delete the patch if it has.
