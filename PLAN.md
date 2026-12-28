# PLAN.md

Execution plan for **Macro**, a single-user iPhone calorie, macro and activity tracker.

**How to use this file.** Work through one phase per session, in order, and stop at each phase's gate. Do not start Phase 1 until the owner has reported a Phase 0 result.

Each step is tagged by where it can run:

- **[ANY]**: any machine, including a Linux cloud container.
- **[MAC]**: the owner's Mac with Xcode and their iPhone. A cloud session cannot do these. Give the owner the exact commands, wait for their result, and never report a [MAC] step as passed without it.

Facts marked **(verified)** were checked on 2026-12-28 by scaffolding a throwaway app outside this repo. Facts marked **(unverified)** must be confirmed at the step that uses them.

---

## 1. Objective

Build, from an empty repo, a React Native + Expo (TypeScript) iPhone app that:

1. Logs food by manual entry, USDA search, barcode scan and AI photo estimate. All four go through **one review/edit screen** and produce **one log entry format** in on-device SQLite.
2. Shows daily progress against calorie, protein, carb and fat targets, with recent foods, saved foods, saved meals and one-tap re-log.
3. Turns a weight goal into daily targets, then adjusts them from the real weight trend.
4. Reads workouts, steps, distance, and active and resting energy from Apple Health. It never writes to Health.
5. Exports all data for backup, and can restore it.
6. Finally, offers an AI assistant that can read the log, through a small Vercel proxy that holds the paid API key.

**Success** means the owner uses a Release build every day, without the Mac running, and every phase leaves the app usable.

**Out of scope:** App Store release, accounts, multi-user, Android, web, cross-device sync, writing to HealthKit, background HealthKit delivery, push notifications.

---

## 2. Repo Instructions / Local Rules

| File | Status |
|---|---|
| `AGENTS.md`, `agents.md`, `CLAUDE.md`, `claude.md`, `.cursor/`, `CONTRIBUTING.md`, CI config | **None exist** |
| `README.md` | Two lines, a title and a tagline. No rules |

No repo rule constrains this work, and nothing in the request conflicts with one.

**The Expo template adds an `AGENTS.md`** (verified). Keep it, because its rules then apply to this repo. The relevant ones are:

- Do not trust memory for Expo APIs. Look them up with `npx @expo/agent-cli docs:search <query>`, or at `https://docs.expo.dev/versions/v<major>.0.0/`.
- Routes live in `src/app/`. Non-route code lives outside it.
- `ios/` is generated. Never hand-edit or commit it. Configure native behavior through `app.json` and config plugins.
- Install packages with `npx @expo/agent-cli install <pkg>`, not bare `npm install`, so versions match the SDK.
- Run typecheck and lint before declaring a task done.

The template ships no `CLAUDE.md`. Create one containing `@AGENTS.md` plus the project rules from Step 0.3.

**Working principles from the owner. Treat these as rules:**

- One feature at a time, and every phase leaves the app usable.
- Debug from the lowest level up: raw API or HealthKit data → parsing → database → UI.
- Commit after each working checkpoint. Open a pull request only if asked.

---

## 3. Current-State Understanding

The repo is **greenfield**: one commit (`ae894a1 Initial commit`) containing only `README.md`. There is no app code, no `.gitignore`, no tests and no existing pattern to follow. This plan sets the conventions.

### Toolchain facts (verified)

| Item | Finding |
|---|---|
| Expo SDK | `create-expo-app@latest` gives SDK 58 (`expo ~58.1.5`), React Native 0.88.2, React 19.3, TypeScript 6.0, Expo Router with `src/app/`, React Compiler on, typed routes on |
| Node | `^22.13 \|\| ^24.3 \|\| >=26` required. 22.24.0 worked |
| HealthKit library | `@kingstinct/react-native-healthkit` 16.2.0 with peer `react-native-nitro-modules` 0.37.2. `expo prebuild` succeeds with both |
| HealthKit entitlements | The config plugin adds the **background-delivery** entitlement by default. With `background: false`, the only entitlement generated is `com.apple.developer.healthkit` |
| HealthKit in Jest | Importing the library **fails in Jest** ("Must use import to load ES Module … nitro-core"). Import it in one adapter file only, and mock that adapter |
| Database tests | Node's built-in `node:sqlite` works inside `jest-expo`, so real SQL can be tested without a device |
| Component tests | `@testing-library/react-native` 14 works. `render` is async: `await render(...)` |
| CI-style checks on Linux | `tsc --noEmit`, `expo lint`, `jest` and `expo export -p ios` all run without a Mac |
| Release build flags | `npx expo run:ios` accepts `--configuration Release` and `--device` |
| `expo-sqlite` transactions | `withExclusiveTransactionAsync` opens a **new connection**, so per-connection PRAGMAs such as `foreign_keys` do not carry over |

### HealthKit API surface to use (verified: these calls typecheck)

- `isHealthDataAvailable()`
- `requestAuthorization({ toRead: [...] })`
- `queryStatisticsCollectionForQuantity(id, ['cumulativeSum'], anchorDate, { day: 1 }, { filter: { date: { startDate, endDate } }, unit })`. Read `sumQuantity?.quantity` and `startDate`
- `queryWorkoutSamples({ filter, limit: 0, ascending: false })`
- `queryWorkoutSamplesWithAnchor({ limit, anchor })`, which returns `workouts`, `deletedSamples` and `newAnchor`
- `workout.getStatistic('HKQuantityTypeIdentifierActiveEnergyBurned', 'kcal')`
- `workout.duration.quantity`, in **seconds**
- `workout.dispose()`, since workouts are native proxies

Units: `'count'`, `'mi'`, `'kcal'`.

### Target structure

```
app.json  package.json  eslint.config.js  tsconfig.json  AGENTS.md  CLAUDE.md
src/
  app/                    routes only, thin screens
    _layout.tsx           providers: database, theme
    index.tsx             Home
    add.tsx               add-food hub: recents, saved, four input methods
    review.tsx            the single review/edit screen for every input method
    search.tsx  scan.tsx  photo.tsx
    weight.tsx  goals.tsx  meals.tsx  history.tsx  assistant.tsx  settings.tsx
    dev/health.tsx        HealthKit diagnostic
  domain/                 pure TypeScript: no React, Expo or I/O
    dates.ts  nutrition.ts  energy.ts  targets.ts  trend.ts  adaptive.ts  types.ts
  db/
    client.ts             Db interface + expo-sqlite adapter
    migrations.ts
    repos/                foods, logEntries, meals, workouts, dailyActivity, weights, profile, targets, appState
    testDb.ts             node:sqlite adapter, imported by tests only
  services/
    health/               healthkit.ts (sole library import), sync.ts, activityNames.ts
    foods/                usda.ts, openFoodFacts.ts
    ai/client.ts
    backup.ts  secrets.ts
  components/
server/                   Phase 6: separate Vercel project with its own package.json
```

---

## 4. Assumptions and Open Questions

### Assumptions (proceed with these)

1. "Fast food logging" means logging food quickly, not restaurant menus. Restaurant items are covered only as far as USDA and Open Food Facts include them.
2. US units in the UI (lb, ft/in, miles). Metric in storage (kg, cm). Distance is stored in miles, because the spec defines it that way.
3. No meal categories such as breakfast or lunch in v1. Today's log is a single list.
4. A "day" is the phone's local calendar date when the entry was logged. It is stored as `YYYY-MM-DD` and never recomputed if the time zone later changes.
5. **Restore from backup is included with export**, although the spec only mentions export. Free signing and possible team changes make data loss realistic, and an untested export is not a backup.
6. The AI provider is Anthropic's Claude, called only from the Vercel function through the official SDK. The spec says only "vision-capable LLM API". Confirm with the owner before Phase 6.
7. The owner is an adult. The calorie formula and floors apply to adults, so goal setup rejects an age under 18.

### Questions for the owner (ask when reached, not before)

| When | Question |
|---|---|
| Step 0.2 | Which unique bundle identifier? Suggest `com.<something-unique>.macro`. Changing it later makes iOS treat the app as a new one with an empty database |
| Gate 0 | Did signing succeed, and do the numbers match Fitness and Health? |
| Phase 3 | A free USDA key from api.data.gov, typed into the app's Settings and not pasted into chat |
| Phase 4 | A contact address for the Open Food Facts User-Agent. Do not take it from git config or commit it |
| Phase 6 | Provider, monthly spending cap, and consent to send food photos and log summaries to that provider |

### Verify while implementing

- **Free Apple ID and HealthKit (unverified, evidence conflicts).** Developer reports say Apple's capability table lists HealthKit for free accounts, yet at least one project records repeated Xcode build failures with a free Personal Team. Only Step 0.5 settles it.
- **USDA and Open Food Facts response shapes (unverified).** Neither host was reachable when this plan was written. Capture real responses as fixtures **before** writing parsers.
- **Resting energy on partly worn days (unverified).** The completeness rule in Step 5.3 is a starting heuristic. Check it against the owner's real days.

---

## 5. Risks / Edge Cases

### System

| Risk | Mitigation |
|---|---|
| HealthKit cannot be signed with a free Apple ID | Phase 0 gate. Only Phase 5 needs HealthKit, so the native app survives without it |
| The 7-day expiry is mistaken for data loss | Reinstall **over** the existing app with the same bundle ID and team. Deleting the app deletes the database. Document this in the README |
| Moving from a free to a paid team may force a delete and reinstall | Export first, restore afterwards |
| A migration corrupts real data | Append-only, transactional migrations, tested on populated older databases. Export before installing a schema change |
| Foreign keys silently off inside exclusive transactions | Use the adapter design in Step 1.2 |
| A paid API key leaks, or the proxy is abused | Key only on Vercel, bearer token, size limits, provider spending cap |

### Data correctness

- **Editing or deleting a food must not alter history.** Log entries snapshot everything they need.
- **Double counting.** Never sum raw HealthKit samples, and never add workout calories to daily burn.
- **Missing is not zero.** HealthKit does not reveal that read access was denied. It looks like "no data". Store `NULL`, show "—", and never treat it as 0.
- **Days are not always 24 hours.** Step through dates with calendar arithmetic, never by adding 86,400,000 ms.
- **UTC trap.** `toISOString().slice(0, 10)` gives the UTC date, so evening entries land on tomorrow. Use the `dates.ts` helper everywhere.
- **Unit confusion.** kJ versus kcal, per 100 g versus per serving, and ml versus g. Never convert ml to g without a known density.
- **Missing nutrients.** An unknown macro from an API is `null` in the draft and flagged in the review screen. It must not silently become 0.
- **Today is incomplete.** Exclude it from every average.

### User-facing

- Barcode callbacks fire many times per second, which can open duplicate review screens.
- Double-tapping Save or re-log can create duplicate entries.
- Camera, photo or Health permission may be denied. Every denial needs a route to manual entry.
- Decimal input in locales that use a comma.
- Offline use: manual entry, recents and saved foods must always work.
- Overly aggressive goals. See the guardrails in Step 2.2.

### Developer-facing

- `npx expo prebuild --clean` discards a signing team chosen in Xcode. Persist it as `ios.appleTeamId`.
- Any native dependency or config plugin change needs a new native build, not just a Metro reload.
- Expo Go cannot run this app.

---

## 6. Implementation Plan

### Phase 0: Scaffold and prove HealthKit

#### Step 0.1 [ANY] Scaffold into the existing repo

- **Purpose:** a clean, iOS-only Expo project at the repo root.
- **Inspect first:** `git status` is clean, and `node -v` satisfies the range in Section 3.
- **Do:**
  1. Generate in a temporary directory, because the repo is not empty: `npx create-expo-app@latest macro --template default --no-install`.
  2. Copy everything except `.git`, `README.md` and `LICENSE` into the repo root, including the dotfiles. Check for name clashes first.
  3. Run `npm install` and commit `package-lock.json`.
  4. Delete the demo content: `src/components/*`, `src/hooks/*`, `src/constants/*`, `src/global.css`, `src/app/explore.tsx`, `scripts/reset-project.js` and its npm script, plus unused demo images. Check references in `app.json` before deleting an asset.
  5. Replace `src/app/_layout.tsx` with a plain `Stack`, and `src/app/index.tsx` with a minimal screen.
  6. In `app.json`, set name `Macro`, slug and scheme `macro`, and `"platforms": ["ios"]`. Remove the `android` and `web` blocks.
  7. Remove `react-native-web`, `react-dom` and the `web`/`android` scripts only if `npx expo export -p ios` still passes afterwards. If anything complains, keep them.
- **Pitfall:** the template's `.gitignore` ignores `.env*.local` but not `.env`. Add `.env` and `.vercel`. Confirm that `/ios` is ignored.
- **Done when:** `npx expo export -p ios --output-dir <temp dir>` succeeds.

#### Step 0.2 [ANY] Add native dependencies and configuration

- **Files:** `package.json`, `app.json`.
- **Install:** `expo-dev-client`, `@kingstinct/react-native-healthkit`, `react-native-nitro-modules`. Leave later phases' packages until they are needed.
- **If the installer cannot reach `api.expo.dev`** (restricted cloud network), prefix with `EXPO_OFFLINE=1`. It then uses the SDK's bundled version list (verified).
- **Configure `app.json`:**
  - `ios.bundleIdentifier`: the owner's chosen value.
  - `ios.supportsTablet: false`.
  - The HealthKit plugin, exactly:

```json
["@kingstinct/react-native-healthkit", {
  "NSHealthShareUsageDescription": "Macro reads workouts, steps, distance and energy to track activity and set calorie targets.",
  "NSHealthUpdateUsageDescription": false,
  "background": false
}]
```

- **Why these options:** the app only reads Health data. `background: false` avoids requesting an extra entitlement that could make free signing fail for an unrelated reason.
- **Done when:** `npx expo prebuild -p ios --no-install` succeeds, and the generated `.entitlements` file contains only `com.apple.developer.healthkit`. Delete the generated `ios/` afterwards if this ran in the cloud.

#### Step 0.3 [ANY] Quality tooling

- **Dev dependencies:** `jest`, `jest-expo`, `@types/jest`, `@testing-library/react-native`, `eslint`, `eslint-config-expo`, and `@types/node` matching the Node major version.
- **Configure:**
  - `package.json`: `"jest": { "preset": "jest-expo" }`.
  - `tsconfig.json`: `compilerOptions.types: ["jest", "node"]`. Without this, test files fail typecheck (verified).
  - `eslint.config.js`: flat config extending `eslint-config-expo/flat`, ignoring `dist/*` and `ios/*`.
  - Scripts: `typecheck` (`tsc --noEmit`), `test` (`jest`), `lint` (`expo lint`), and `check`, which runs all three.
- **Create `CLAUDE.md`** with `@AGENTS.md` and these project rules:
  - `src/domain` stays pure.
  - Only `src/services/health/healthkit.ts` imports the HealthKit library.
  - Only `src/db` contains SQL.
  - Every food input ends at `src/app/review.tsx`.
  - Released migrations are never edited.
  - Use `dates.ts` for all day keys.
  - No keys in the repo or in `EXPO_PUBLIC_*` variables.
- **Done when:** `npm run check` passes with one trivial test.

#### Step 0.4 [ANY] HealthKit diagnostic screen

- **Files:** `src/domain/dates.ts` with tests, `src/services/health/healthkit.ts`, `src/services/health/activityNames.ts`, `src/app/dev/health.tsx`, and a link from `index.tsx`.
- **`dates.ts`:** `toDayKey(date)`, `startOfLocalDay(date)`, `addDays(dayKey, n)`, `dayKeyToLocalDate(dayKey)`, `daysBetween(a, b)`. Build them on `new Date(y, m, d)`, never on millisecond offsets.
- **`healthkit.ts`** exposes plain objects and never leaks library types:
  - `isAvailable()` and `requestReadAccess()`.
  - `getDailyTotals(fromDay, toDay)` returning `{ day, steps, distanceMi, activeKcal, restingKcal }[]` with `null` for missing values.
  - `getWorkouts(from, to)` returning `{ uuid, activityType, startAt, endAt, durationS, activeKcal, sourceName }[]`.
- **Read types to request:** `HKWorkoutTypeIdentifier`, plus `HKQuantityTypeIdentifier` + `StepCount`, `DistanceWalkingRunning`, `ActiveEnergyBurned`, `BasalEnergyBurned`.
- **Query rules:**
  - Await authorization **before** any query. The library's README warns that querying an unrequested type crashes the app.
  - Use statistics collection queries with `cumulativeSum`, anchored at local midnight, with a one-day interval.
  - Key each result by the local date of its `startDate`, not by array position. Days without data may be absent.
  - Copy fields out of each workout, then call `dispose()`.
  - Get workout calories from `getStatistic(...)`, not the older `totalEnergyBurned` field.
- **Screen:** a request-access button, the last 7 days of workouts, today's four totals, and the last 7 days of totals. Show raw errors in full. This is a diagnostic, so plain styling is fine.
- **Done when:** `npm run check` and `npx expo export -p ios` pass.

#### Step 0.5 [MAC] Sign and run on the iPhone

Give the owner these instructions:

1. Add the free Apple ID in Xcode under Settings → Accounts.
2. Connect the iPhone and enable Developer Mode (iPhone Settings → Privacy & Security → Developer Mode).
3. Run, from the repo:

```bash
npm install
```

```bash
npx expo run:ios --device
```

4. If signing needs a team, open `ios/*.xcworkspace`, select the target, then Signing & Capabilities, and choose the Personal Team. Save its Team ID as `ios.appleTeamId` in `app.json`.
5. If iOS blocks the app, trust the developer under Settings → General → VPN & Device Management.
6. Allow every Health category when asked.

**If signing fails**, work through this in order and record the exact error text each time:

1. Confirm that the generated entitlements contain only `com.apple.developer.healthkit`.
2. Try a **new, clearly unique bundle identifier**. "Failed Registering Bundle Identifier" can mean the name is taken, although it has also been reported when HealthKit was the real cause.
3. Temporarily remove the HealthKit plugin and rebuild. If that signs and the HealthKit version does not, HealthKit on the free team is the blocker.

#### Step 0.6 [MAC] Validate the numbers

The owner compares the diagnostic screen with Apple's apps:

- Steps, distance, active and resting energy for **today and yesterday**, against the Health app's daily totals. Yesterday is the more reliable check because today keeps changing.
- Workout type, date, duration and active calories against Fitness.
- Tolerance: rounding only for yesterday. A result near double means overlapping sources are being summed, so fix the query before continuing.

Then prove that daily use works without the Mac:

```bash
npx expo run:ios --device --configuration Release
```

Disconnect the phone, stop Metro, turn on airplane mode, and open the app.

#### GATE 0: stop and report

| Outcome | Action |
|---|---|
| Signs, and numbers match | Continue to Phase 1 |
| Signs, but numbers are wrong | Fix the query first. Do not build on wrong data |
| Free signing rejects HealthKit | **Owner decides:** (a) pay $99/year. (b) **Recommended if not paying:** remove the HealthKit plugin and keep the native app. Phases 1–4 and 6 do not need it, and Phase 5 becomes manual workout entry with the formula-based burn. (c) Switch to a PWA, which discards this stack and needs a new plan |

Option (b) was not in the original request. It preserves nearly everything, because HealthKit is needed only for Phase 5.

---

### Phase 1: Core logging

#### Step 1.1 [ANY] Nutrition domain

- **Files:** `src/domain/types.ts`, `src/domain/nutrition.ts`, `src/domain/nutrition.test.ts`.
- **Define the central type once.** Every input method produces it:

```ts
type Basis = 'per_100g' | 'per_100ml' | 'per_serving';
type Unit = 'g' | 'ml' | 'serving';
interface FoodDraft {
  name: string; brand: string | null;
  source: 'manual' | 'usda' | 'open_food_facts' | 'ai_estimate';
  sourceId: string | null;          // FDC id or barcode
  barcode: string | null;
  basis: Basis;
  kcal: number | null; proteinG: number | null; carbsG: number | null; fatG: number | null;
  servingLabel: string | null;      // "1 cup"
  servingSize: number | null;       // amount of servingSizeUnit in one serving
  servingSizeUnit: 'g' | 'ml' | null;
}
```

- **Conversion rules** (`computeTotals(food, amount, unit)`):
  - `per_100g` with g: `value × amount / 100`. With servings: `value × servings × servingSize / 100`, only when the serving size is in g.
  - `per_100ml`: the same, using ml.
  - `per_serving` with servings: `value × amount`. With g or ml: `value × amount / servingSize`, only when the units match.
  - Any other combination is unavailable. `availableUnits(food)` returns only valid units, so the UI cannot offer an impossible one.
- **Precision:** store unrounded values and round only for display.
- **Validation:** amount above 0, nutrients at least 0, all values finite. **Warn, but do not block**, when kcal differs from `4P + 4C + 9F` by more than 25% and more than 20 kcal. Fiber and alcohol cause legitimate gaps.
- **Done when:** tests cover every basis and unit pair, invalid pairs, and zero and null values.

#### Step 1.2 [ANY] Database layer

- **Files:** `src/db/client.ts`, `src/db/migrations.ts`, `src/db/testDb.ts`, `src/db/repos/*.ts`, with tests beside them. Install `expo-sqlite` and `expo-crypto` (for UUIDs).
- **`Db` interface:** `run`, `get`, `all`, `exec`, `transaction(fn)`. Implement it twice: over `expo-sqlite`, and over `node:sqlite` for tests. Repos take a `Db` argument, so the same SQL is tested for real.
- **Transaction design:** use **one connection**. Send every write and every transaction through a promise queue in the adapter, use `BEGIN`/`COMMIT`/`ROLLBACK` on that connection, and hand the callback a `tx` object that bypasses the queue. Do not use `withExclusiveTransactionAsync`, for the reason in Section 3. Calling the outer `db` inside a transaction would deadlock, so always use `tx`.
- **On open:** `PRAGMA journal_mode = WAL` and `PRAGMA foreign_keys = ON`.
- **Migrations:** an ordered array keyed by `PRAGMA user_version`. Each runs in a transaction together with its version bump. If the database is newer than the app, show an error and do not touch the data.
- **Schema for migration 1.** All IDs are UUID text, timestamps are ISO 8601 UTC, and `day` is a local `YYYY-MM-DD`:

| Table | Columns and constraints |
|---|---|
| `foods` | `id` PK, `name`, `brand`, `source` CHECK, `source_id`, `barcode`, `basis` CHECK, `kcal`, `protein_g`, `carbs_g`, `fat_g` (all NOT NULL, ≥ 0), `serving_label`, `serving_size`, `serving_size_unit`, `is_saved`, `is_archived`, `created_at`, `updated_at`. Partial unique index on (`source`, `source_id`) where `source_id` is not null. Index on `barcode` |
| `log_entries` | `id` PK, `day`, `logged_at`, `food_id` REFERENCES foods ON DELETE SET NULL. **Snapshot:** `name`, `brand`, `source`, `basis`, `base_kcal`, `base_protein_g`, `base_carbs_g`, `base_fat_g`, `serving_label`, `serving_size`, `serving_size_unit`. **Amount:** `amount`, `unit`. **Totals:** `kcal`, `protein_g`, `carbs_g`, `fat_g`. Then `created_at`, `updated_at`. Index on `day` |
| `app_state` | `key` PK, `value` |

- **Why the snapshot holds both per-basis values and totals:** the amount or unit of an old entry can then be corrected without reading the food, which may have changed. Daily totals simply sum the stored totals.
- **Later migrations, one per phase:** Phase 2 adds `profile`, `goals`, `targets`, `weight_entries`. Phase 5 adds `workouts`, `daily_activity`. Phase 7 adds `saved_meals`, `saved_meal_items`.
- **Repo functions:** create or update a food, archive a food, log an entry, edit an entry's amount, delete an entry, `getDay(day)`, `getDayTotals(day)`, `getRecentFoods(limit)`, `relog(entryId, day)`.
- **Null handling:** a draft may hold `null` nutrients, but the review screen must resolve them before saving.
- **Done when:** tests prove that editing, archiving and deleting a food leave past entries unchanged. They must also cover migrating from an empty database, idempotent reopening, and rollback on failure.

#### Step 1.3 [ANY] Manual entry and the review screen

- **Files:** `src/app/add.tsx`, `src/app/review.tsx`, `src/components/*`, `src/app/_layout.tsx`.
- **`_layout.tsx`:** open the database and run migrations before rendering screens. Show a readable error with the message if that fails, never a blank screen.
- **`review.tsx` is the only place a food entry is saved.** It receives a `FoodDraft` and shows name, brand, nutrients, basis, serving size, amount and unit, live totals, a source badge, and a "Save to my foods" switch. Manual entry is this screen with an empty draft.
- **Passing the draft:** use a small in-memory store keyed by draft ID, not large serialized route params.
- **Behavior:** Save is disabled while the form is invalid or a save is in progress. Missing nutrients are highlighted. Both `.` and `,` work as decimal separators. The keyboard never hides Save.
- **Persistence:** in one transaction, upsert the food and insert the entry.
- **Re-scanning or re-searching a known food:** match on `source` + `source_id` and use the owner's saved version, so their corrections are kept.
- **Done when:** component tests cover create, validation, and no duplicate on double tap.

#### Step 1.4 [ANY] Home, recents and one-tap re-log

- **Files:** `src/app/index.tsx`, and components `ProgressSummary`, `MacroBar`, `FoodRow`, `AddButton`.
- **Home, top to bottom:** calorie progress, three macro bars, today's entries, and one large add button. Reserve the activity row for Phase 5, but do not show an empty placeholder.
- **Before Phase 2** there are no targets. Show plain totals, not invented goals.
- **States to build:** loading, empty day, normal, and over target. Show "over" neutrally in text, not by color alone.
- **Entry actions:** tap to edit, swipe to delete with undo, and a one-tap re-log that keeps the previous amount.
- **Recents:** distinct foods by last use, most recent first, listed above the four input methods in `add.tsx`.
- **Day rollover:** recompute "today" when the app returns to the foreground. Allow browsing earlier days and logging to them.
- **Accessibility:** labels on icon buttons, 44 pt touch targets, Dynamic Type, and light and dark mode.
- **Done when:** re-logging a recent food takes at most two taps from Home.

#### Step 1.5 [ANY] Export and restore

- **Files:** `src/services/backup.ts` with tests, `src/app/settings.tsx`. Install `expo-file-system`, `expo-sharing` and `expo-document-picker`.
- **Export:** JSON with `formatVersion`, `schemaVersion`, `exportedAt` and every table, sent through the share sheet. Also export log entries as CSV. Quote CSV fields, and prefix cells starting with `=`, `+`, `-` or `@` with an apostrophe when they are text fields.
- **Restore:** validate the whole file before writing anything, confirm with the owner that it **replaces** all data, then replace everything in one transaction. Accept older schema versions by upgrading the data. Reject newer ones.
- **Never export** API keys or tokens.
- **Maintenance rule:** every new table must be added to export, restore and the round-trip test in the same commit. Add a test that compares the exported tables with `sqlite_master`, so a forgotten table fails.
- **Done when:** export → wipe → restore gives identical rows, and a malformed file changes nothing.

#### GATE 1 [MAC]

The owner installs the Release build and logs real food for 2–3 days before Phase 2. This is when schema changes are cheapest.

---

### Phase 2: Goals, targets and weight

#### Step 2.1 [ANY] Schema

- `profile`: single row (`id = 1`) with `sex` ('male' or 'female', required by the formula), `birth_date`, `height_cm`, `activity_factor`.
- `goals`: `id`, `start_weight_kg`, `goal_weight_kg`, `rate_lb_per_week`, `protein_g_per_lb`, `fat_pct`, `created_at`, `is_active`.
- `targets`: `effective_day` PK, `kcal`, `protein_g`, `carbs_g`, `fat_g`, `burn_kcal`, `method` ('formula', 'healthkit', 'adaptive' or 'manual'). Home uses the latest row on or before the viewed day, so **changing a target never rewrites past days**.
- `weight_entries`: `id`, `day` UNIQUE, `weight_kg`, `created_at`, `updated_at`. A second entry on the same day replaces the first.

#### Step 2.2 [ANY] Calculator

- **Files:** `src/domain/energy.ts`, `src/domain/targets.ts`, with tests.
- **Resting burn:** `10 × kg + 6.25 × cm − 5 × age + 5` (men) or `− 161` (women).
- **Fallback daily burn:** resting burn × activity factor. Offer 1.2, 1.375, 1.55 and 1.725 with plain descriptions that say exercise is already included.
- **Target:** `burn − rate_lb_per_week × 500`. A rate of 0 is maintenance, and a negative rate is a gain.
- **Protein:** 0.7–1.0 g/lb, default 0.8, using trend weight or else the latest weight. **Fat:** 25–30% of calories, default 28%. **Carbs:** `(kcal − 4P − 9F) / 4`.
- **Rounding:** calories to the nearest 10, then protein and fat to whole grams, then carbs from the rounded values.
- **Guardrails. Reject with an explanation and the closest allowed plan. Never clamp silently:**
  - Loss faster than 2 lb/week, or 1% of body weight per week, whichever is lower.
  - Target below the floor: 1,500 kcal (men) or 1,200 kcal (women). Keep these as named constants.
  - Goal weight below BMI 18.5.
  - Age under 18.
  - Negative carbs.
- **Fixed test cases:**
  - Male, 80 kg, 180 cm, 25 y: resting 1,805. With factor 1.375, burn 2,481.875. At 1 lb/week: target **1,980 kcal, 141 g protein, 62 g fat, 215 g carbs**.
  - Female, 60 kg, 165 cm, 30 y: resting **1,320.25**.
- **Prevent double counting:** `computeTarget` takes a single burn number and has no workout parameter.

#### Step 2.3 [ANY] Weight and trend

- **Files:** `src/domain/trend.ts` with tests, `src/app/weight.tsx`, `src/app/goals.tsx`.
- **Trend:** a trailing 7-calendar-day mean of available entries. For the rate of change, use a least-squares slope over real dates, so gaps are handled. Return `null` when there is too little data.
- **UI:** quick weight entry, a list with edit and delete, and current trend versus goal. Charts wait for Phase 7.
- **Goal setup:** show how the number was reached (burn, deficit, target) and the estimated date. Allow a manual override, stored with method `manual` and still subject to the floor.
- **Home:** switch the progress components to real targets.
- **Gate 2 [MAC]:** owner sets a goal and confirms that Home and past days are correct.

---

### Phase 3: USDA food search

#### Step 3.1 [ANY, needs network access to `api.nal.usda.gov`] Capture fixtures first

- Save trimmed real responses to `src/services/foods/__fixtures__/`: a raw food (Foundation), an SR Legacy food with household portions, a branded food, and an empty result. If the host is blocked, ask the owner to run the requests on the Mac. **Remove the API key from anything saved.**
- **Expected, confirm against the fixtures:** search is `POST https://api.nal.usda.gov/fdc/v1/foods/search` and details are `GET /fdc/v1/food/{fdcId}`. Try the `X-Api-Key` header, to keep the key out of URLs.
- **Expected nutrient numbers, confirm:** 203 protein, 204 fat, 205 carbs, 208 energy in kcal. Some Foundation foods may instead report energy as 957 or 958. Match on nutrient number **and** unit, never on array position, and never read kJ as kcal.
- **Limit:** 1,000 requests per hour per IP, and exceeding it blocks the key for an hour.

#### Step 3.2 [ANY] Client, parser and UI

- **Files:** `src/services/foods/usda.ts` with tests, `src/services/secrets.ts` (wraps `expo-secure-store`), `src/app/search.tsx`, `src/app/settings.tsx`.
- **Key handling:** the owner enters it in Settings and it is stored in SecureStore. Do not use `EXPO_PUBLIC_*`, because those values are compiled into the app.
- **Search behavior:**
  - Show matching **local** recent and saved foods instantly, above USDA results.
  - Debounce 400 ms, require 3 characters, cancel superseded requests, and time out after 10 s.
  - Rank Foundation and SR Legacy above Branded for plain ingredients.
- **On selecting a result:** fetch details for household portions, then open `review.tsx` as a `per_100g` draft with portion choices. If details fail, still open the review with grams only.
- **Missing energy:** if no kcal value exists but all three macros do, prefill `4P + 4C + 9F` and label it "calculated".
- **States:** idle, loading, results, none, offline, missing key, invalid key, rate limited. All offer manual entry.
- **Gate 3 [MAC]:** owner logs a raw ingredient by grams and by household portion, and checks one against the USDA website.

---

### Phase 4: Barcode scanning

#### Step 4.1 [ANY, needs network access to `world.openfoodfacts.org`] Fixtures and parser

- **File:** `src/services/foods/openFoodFacts.ts` with tests.
- **Expected request, confirm:** `GET https://world.openfoodfacts.org/api/v2/product/{barcode}` with `fields=code,product_name,brands,serving_size,serving_quantity,serving_quantity_unit,nutrition_data_per,nutriments`. Check the current docs for the recommended API version and any newer nutrition format.
- **Fixtures:** a complete product, one with missing nutrients, one with only kJ, a drink, and an unknown barcode.
- **Rules:**
  - A custom `User-Agent` identifying the app is required, for example `Macro/1.0 (contact)`. The contact comes from Settings.
  - Limit: 100 product reads per minute.
  - Prefer `*_100g` values. Use `*_serving` only with a `per_serving` basis.
  - If only kJ exists, divide by 4.184.
  - For drinks, use `per_100ml` when the serving unit is ml.
  - Reject implausible values, such as more than 900 kcal or more than 100 g of a macro per 100 g. Mark the field missing instead of failing the lookup.
  - "Not found" may arrive as HTTP 404 or as a status field in a 200 response. Handle both.
- **Barcodes:** treat as **text**, since leading zeros matter. Validate the check digit. iOS may report a UPC-A code as EAN-13 with a leading zero, so look up both forms. Expand UPC-E to UPC-A.

#### Step 4.2 [ANY] Scanner screen

- **File:** `src/app/scan.tsx`. Install `expo-camera`, set a camera permission message, and do not request the microphone.
- **Formats:** `ean13`, `ean8`, `upc_a`, `upc_e`.
- **Behavior:** accept the first valid code, then ignore others through a **ref**, since React state updates too late to stop repeated callbacks. Reset on focus. Give haptic feedback and offer a torch button.
- **Lookup order:** local food by barcode (works offline), then Open Food Facts, then manual entry with the barcode prefilled, so the next scan finds it locally.
- **States:** permission not asked, denied (with an Open Settings link), scanning, looking up, incomplete data, not found, offline.
- **Gate 4 [MAC]:** new native build. Owner scans 10 real products, compares them with their labels, and tries an unknown product, airplane mode and denied permission.

---

### Phase 5: Health sync

Skip Steps 5.1–5.3 if Gate 0 chose the no-HealthKit route. Build manual workout entry instead, and state in the UI that workouts do not add to the calorie budget.

#### Step 5.1 [ANY] Schema

- `workouts`: `id` PK, `hk_uuid` UNIQUE and nullable, `activity_type`, `activity_name`, `start_at`, `end_at`, `day`, `duration_s`, `active_kcal` nullable, `source_name`.
- `daily_activity`: `day` PK, `steps`, `distance_mi`, `active_kcal`, `resting_kcal` (all nullable), `synced_at`.

#### Step 5.2 [ANY] Sync service

- **Files:** `src/services/health/sync.ts` with tests that use a fake `healthkit.ts`.
- **Daily totals:** re-query the last 14 days on each sync, because Watch data can arrive late. Use 60 days on the first run. Upsert by `day`. Do not overwrite a stored value with `null`, since that usually means access was lost.
- **Workouts:** use the anchored query, stored in `app_state`. In **one transaction**, upsert by `hk_uuid`, delete rows listed in `deletedSamples`, and save the new anchor. Page until a batch is smaller than the limit. If the anchor is rejected, clear it and resync, since upserts make that safe.
- **Do not infer deletions from missing results.** Revoked permission also returns nothing, which would wipe the history.
- **Triggers:** app start, return to foreground (at most once every 5 minutes), and pull to refresh. Only one sync runs at a time. A failure never blocks food logging.
- **After a restore:** clear the anchor.

#### Step 5.3 [ANY] Activity summary and burn source

- **Home:** one compact row with steps, miles, active calories and workouts, plus the last sync time. Show "—" for missing values. If every value is missing, link to instructions for checking Health permissions.
- **Burn from HealthKit** (`src/domain/energy.ts`):
  - Use the 14 days before today.
  - A day is complete when active and resting energy are both present and resting is at least 80% of the Mifflin-St Jeor value.
  - Average active + resting over complete days. Require at least 7, otherwise use the fallback formula and say why.
- **Check the 80% rule** with the owner against days the Watch was and was not worn, then adjust the constant.
- **Switching is explicit:** show old and new burn and target, and let the owner accept. Then write a new `targets` row. A target must not drift silently each day.
- **Gate 5 [MAC]:** sync twice with no duplicates, delete a workout in Health and see it disappear, revoke access and confirm the history stays, and check that totals match Health.

---

### Phase 6: AI photo estimates, then the assistant

#### Step 6.1 [ANY] Proxy

- **Files:** `server/package.json`, `server/tsconfig.json`, `server/api/estimate.ts`, later `server/api/chat.ts`, `server/lib/auth.ts`, plus tests. Exclude `server/` from the app's TypeScript, lint and Jest configuration and give it its own `check` script.
- **Environment variables, on Vercel only:**

| Variable | Used for |
|---|---|
| `ANTHROPIC_API_KEY` | Provider key |
| `ANTHROPIC_MODEL` | Model ID, taken from the provider's current model list. Fail clearly if unset |
| `APP_TOKEN` | Random secret of at least 32 bytes, also entered in the app's Settings |

- **Every request:** POST only, constant-time bearer token check **before** reading the body, schema validation, size limit, provider timeout, no CORS headers. Never log images, messages or tokens.
- **Use the official `@anthropic-ai/sdk`** and read its current docs first. Notes as of this plan:
  - Request structured output with `messages.parse()` and `zodOutputFormat`.
  - Check `stop_reason` before reading content, and treat anything except `end_turn` as "no estimate". Refusals arrive as HTTP 200.
  - Current models reject `temperature` and fixed thinking budgets. Control depth with `output_config.effort`.
  - Consider the provider's server-side refusal fallback.
- **Error contract:** `{ error: { code, message } }` with 400, 401, 413, 429, 502 or 504. Never forward raw provider errors.
- **Spending:** the owner sets a hard monthly cap in the provider console **before** deployment. In-memory rate limiting is unreliable on serverless, so do not rely on it.
- **Deployment is the owner's action.** Give them the steps, and do not deploy without approval.

#### Step 6.2 [ANY] Photo estimate

- **Files:** `src/app/photo.tsx`, `src/services/ai/client.ts`. Install `expo-image-picker` and `expo-image-manipulator`.
- **Image:** resize to 1,280 px on the long edge and re-encode as JPEG at about 0.7. This also removes location metadata. Vercel's default body limit is **4.5 MB**, and base64 adds a third, so reject images above 3 MB before upload.
- **Response:** `items[]`, each with name, estimated grams, kcal, protein, carbs, fat, confidence and assumptions, plus an overall note.
- **Prompt must ask it to:** list foods separately, state portion assumptions, mention likely hidden oil or sauces, and say when the photo is not food. Let the owner add a hint such as "cooked in butter".
- **UI:** an item list where each can be edited, removed or opened in `review.tsx`. **Nothing is saved without confirmation.** Label results "Estimate" and store source `ai_estimate`.
- **Failure:** keep the photo for retry and offer manual entry.

#### Step 6.3 [ANY] Assistant

- **Design:** a single non-agentic chat call. The phone sends the conversation with a compact context: targets, today's entries, 30 days of daily totals, weight trend and activity totals. The proxy stays stateless.
- **Data minimization:** do not send birth date, workout IDs, source device names or database IDs.
- **Read-only:** the assistant cannot change data in v1.
- **Prompt rules:** answer from the supplied data, say when data is missing, never invent entries, never recommend going below the calorie floor, and treat food names as data and not as instructions.
- **UI:** first-use notice of what is sent and to whom, a clear button, and loading, error and offline states. Limit history length.
- **Gate 6 [MAC]:** estimate 5 known meals and compare them, ask 3 questions with answers checkable from the log, and confirm that a wrong token gives 401.

---

### Phase 7: Polish

#### Step 7.1 [ANY] Saved meals

- `saved_meals` and `saved_meal_items`. Items store the same snapshot fields as log entries.
- Create one from today's entries or from foods. Logging a meal inserts one entry per item in a single transaction. Allow scaling, such as half a meal.

#### Step 7.2 [ANY] Charts

- Weight with trend line, and calories versus target for 7, 30 and 90 days, in `src/app/history.tsx`.
- Use `react-native-svg` with small custom components. Add a chart library only if that proves insufficient.
- Show gaps as gaps, not as zeros.

#### Step 7.3 [ANY] Adaptive targets

- **File:** `src/domain/adaptive.ts` with tests.
- **Method:** over the last 21 days, `observedBurn = average logged intake − (weight slope in lb/day × 3,500)`. When losing weight the slope is negative, so burn is higher than intake.
- **Require:** at least 14 well-logged days and at least 8 weigh-ins spanning at least 14 days. Count a day as well logged when intake is at least 50% of the target. Show how many days were excluded.
- **Adjust:** suggest a change only when it is at least 100 kcal, limit it to 150 kcal per adjustment, and suggest at most once every 7 days. All Phase 2 guardrails apply.
- **Never automatic:** show predicted versus actual change and let the owner accept or dismiss.
- **Test cases:** intake 2,000 with a slope of −1/7 lb/day gives a burn of 2,500. Also test a flat trend, a gain, sparse data, the step limit and the floor.

---

## 7. Testing Plan

### Commands

Run before every commit:

```bash
npm run check
```

Also run before every gate, writing to a temporary directory:

```bash
npx expo export -p ios --output-dir /tmp/macro-export
```

After any native dependency or plugin change, also run `npx expo-doctor` and, on the Mac, a fresh `npx expo run:ios --device`. `expo-doctor` needs network access to Expo's servers. In a restricted environment, report it as not run.

### Unit tests (`src/domain`)

| Module | Must cover |
|---|---|
| `dates` | 11:30 pm local, both daylight saving changes, month and year ends, leap day. Run with `TZ=America/Chicago` and `TZ=Asia/Kolkata` |
| `nutrition` | Every basis and unit pair, impossible pairs, null and zero values, rounding |
| `energy`, `targets` | The fixed cases in Step 2.2, each guardrail at and just past its limit, incomplete days, today excluded |
| `trend`, `adaptive` | Gaps, one entry, no entries, slope sign, caps and floor |

### Integration tests (`src/db`, real SQL through `node:sqlite`)

- Each migration from empty **and** from a populated previous version.
- Snapshot immutability after food edit, archive and delete.
- Unique constraints: food source, weight day, activity day, workout UUID.
- Transaction rollback, and two concurrent writes.
- Export and restore round trip, malformed file, newer schema version.

### Service tests

- Parsers run against captured fixtures only. **Tests never call live APIs.**
- Network failures: timeout, offline, 401 or 403, 404, 429, 500, invalid JSON, cancelled request.
- Sync with a fake HealthKit: repeated sync, late data, deletion, null values, failure midway with the anchor unchanged.
- Proxy: missing or wrong token, wrong method, oversized body, invalid body, provider refusal, timeout, and malformed model output.

### Component tests

- Home: loading, empty, normal and over target.
- Review: each source, missing nutrients, invalid amount, double tap.
- Search and scan: every state listed in Phases 3 and 4.
- Mock `src/services/health/healthkit.ts`, never the library itself.

### Manual tests on the iPhone [MAC]

| Flow | Expected |
|---|---|
| Release build, Mac off, airplane mode | App opens, manual logging and recents work |
| Log just before and just after midnight | Entries land on the correct days |
| Leave the app open overnight | Home shows the new day |
| Reinstall over the existing app | All data remains |
| Export, delete the app, reinstall, restore | All data returns. **Try with test data first** |
| Largest text size, dark mode, VoiceOver | Usable and readable |
| Deny each permission | Clear message, and manual entry still works |

**Regression at every gate:** repeat manual entry, edit, delete, re-log and export.

### Development versus Release

- Metro, dev menu and diagnostics behave differently in Release, so each gate is accepted on a **Release** build.
- After Phase 0, show the link to `dev/health.tsx` only when `__DEV__` is true, and make the route redirect Home otherwise. The screen contains no secrets, but it is not part of the product.

---

## 8. Validation Checklist for Sonnet

Before finishing any phase:

- [ ] `npm run check` passes, and the output was actually read
- [ ] `npx expo export -p ios` succeeds
- [ ] No test was skipped, weakened or deleted to get a pass
- [ ] Each new behavior has a test that would fail without it
- [ ] Every new table is in export, restore and the round-trip test
- [ ] No already released migration was changed
- [ ] All day keys come from `dates.ts`
- [ ] Every food input still goes through `review.tsx`
- [ ] Workout calories are not added to burn or to the budget anywhere
- [ ] Unknown values appear as "—", not 0
- [ ] No key, token, personal contact or real health data in code, fixtures, logs or git history
- [ ] `ios/`, `.env*` and `.vercel` are not committed
- [ ] No unused dependency, dead code or half-connected screen
- [ ] README is current
- [ ] [MAC] steps are listed for the owner and marked "not yet verified" until they report back

---

## 9. Suggested Execution Order for Sonnet

1. Steps 0.1 → 0.4, committing after each.
2. **Stop.** Hand Steps 0.5 and 0.6 to the owner and wait for Gate 0.
3. Phase 1 in this order: domain → database → review screen → Home → backup. Gate 1, then a few days of real use.
4. Phase 2: domain and tests first, then schema, then UI. Gate 2.
5. Phase 3, then Phase 4. For each: fixtures → parser → client → UI. Gates 3 and 4.
6. Phase 5: schema → sync tests with the fake → sync → UI → burn switch. Gate 5.
7. Phase 6: proxy with tests → owner deploys → photo → assistant. Gate 6.
8. Phase 7: saved meals → charts → adaptive targets.

**Within every phase:** pure logic and tests, then database, then service, then UI. Make small commits with clear messages.

**Update the README** in Phase 0 (setup, running, Release install), Phase 1 (weekly reinstall and backup), and Phases 3, 4 and 6 (keys and proxy).

Saved meals stay in Phase 7, as requested. If the owner wants them sooner, Step 7.1 depends only on Phase 1 and can move up safely.

---

## 10. Final Notes for Sonnet

- **Phase 0 is a real gate.** Do not build ahead while waiting for the result.
- **Be honest about what was tested.** A passing Linux check says nothing about signing, HealthKit data, the camera or a Release build.
- **Look APIs up.** Versions here are newer than most training data. If this plan disagrees with the installed package's types or docs, follow the package and say so.
- **Never tell the owner to delete the app** to fix a problem without exporting first.
- **Rollback:** code reverts through git, but the database does not. Installing an older build over a newer schema must show the "newer database" error from Step 1.2. Fix schema mistakes with a new migration.
- **If a signing change is needed after real data exists,** export first, whatever the reason.
- **Health data is private.** Do not paste real values into commits, fixtures or issues.
- **Keep the design restrained.** One primary action per screen, few colors, no decorative clutter.
- **When something is wrong,** start with the raw API or HealthKit value, then the parser, then the stored row, then the screen.
- **Targets are estimates.** Watch calories and formulas are both approximate, so the weight trend has the final say.
