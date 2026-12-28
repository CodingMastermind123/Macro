@AGENTS.md

## Project rules

See `PLAN.md` for the phases and their gates.

- `src/domain` stays pure: no React, Expo or I/O.
- Only `src/services/health/healthkit.ts` imports the HealthKit library.
- Only `src/db` contains SQL.
- Every food input ends at `src/app/review.tsx`.
- Released migrations are never edited.
- Use `src/domain/dates.ts` for all day keys.
- No keys in the repo or in `EXPO_PUBLIC_*` variables.
