# Design: New 4-Day Program + Machine Settings Records

**Date:** 2026-06-09
**Status:** Approved

## Overview

Two changes to Sanctum:

1. **Replace** the existing 6-day program with a new 4-day program (Upper / Lower / Push / Pull).
2. **Add** a "machine settings" feature: a free-text setup note per machine (e.g. bench/seat position) that carries forward from one workout to the next.

Both are user-approved. The 4-day plan fully replaces the 6-day plan; existing workout history remains viewable (read-only) but no longer matches the active grid.

---

## 1. New Program Data (`src/data/program.ts`)

Replace `workoutDays` entirely. Program-level changes:

- `daysPerCycle: 4` (was 6)
- `deloadIntervalWeeks: 5` (unchanged)

Every exercise uses: `sets: 2`, `reps: '5-10'`, `rest: '3 min'`, `notes: ''`.

### Day 1 — Upper

| # | Exercise | category | perSide |
|---|---|---|---|
| 1 | Incline Machine Press | chest | |
| 2 | Wide Grip Lat Pulldown | back | |
| 3 | Pec Fly Machine | chest | |
| 4 | Chest Supported Machine Rows w/ Pronated Grip | back | |
| 5 | Seated Machine OHP | shoulders | |
| 6 | Seated Hammer Dumbbell Curls | biceps | |
| 7 | Weighted Dips | triceps | |

### Day 2 — Lower

| # | Exercise | category | perSide |
|---|---|---|---|
| 1 | Leg Extensions | legs | |
| 2 | Seated Leg Curls | legs | |
| 3 | Pendulum Squats | legs | |
| 4 | 45 Degree Extensions | legs | |
| 5 | ADduction Machine | legs | |
| 6 | Standing Calf Press | legs | |
| 7 | Ab Crunch Machine | abs | |

### Day 3 — Push

| # | Exercise | category | perSide |
|---|---|---|---|
| 1 | Seated Machine Press | chest | |
| 2 | Seated Low to High Cable Flys | chest | |
| 3 | Pec Fly Machine | chest | |
| 4 | Seated Machine OHP | shoulders | |
| 5 | Cuffed Single Arm Cable Lateral Raises | shoulders | ✓ |
| 6 | Single Arm Tricep Pushdowns | triceps | ✓ |
| 7 | Dip Machine | triceps | |

### Day 4 — Pull

| # | Exercise | category | perSide |
|---|---|---|---|
| 1 | Chest Supported Machine Rows w/ Pronated Grip | back | |
| 2 | Single Arm Lat Pulldown | back | ✓ |
| 3 | Chest Supported Machine Rows W/ Neutral Grip | back | |
| 4 | Neutral Grip Wide Lat Pulldown | back | |
| 5 | Rear Delt Fly Machine | shoulders | |
| 6 | Single Arm Preacher Curls | biceps | ✓ |
| 7 | Seated Dumbbell Curls Neutral Grip W/ Upper Arm Support | biceps | |
| 8 | Ab Crunch Machine | abs | |

Note: "Pec Fly Machine", "Seated Machine OHP", "Chest Supported Machine Rows w/ Pronated Grip", and "Ab Crunch Machine" intentionally repeat across days — the shared-per-machine settings key (below) relies on identical names.

---

## 2. Rest Timer Becomes Data-Driven

Currently `getRestTimerSeconds(category)` returns rest seconds from a category map, and `Workout.tsx` calls it with `exercise.category`.

Change: rest is driven by the exercise's own `rest` string field.

- Add `parseRestToSeconds(rest: string): number | null` — parses `'3 min'` → 180, `'90 sec'` → 90, `'2 min'` → 120. Returns `null` on unparseable input.
- Add `getRestSecondsForExercise(exercise: Exercise): number` — uses `parseRestToSeconds(exercise.rest)` when parseable, else falls back to the existing category map (`getRestTimerSeconds(exercise.category)`).
- `Workout.tsx` set-completion handler calls `getRestSecondsForExercise(exercise)` instead of `getRestTimerSeconds(exercise.category)`.

`getRestTimerSeconds` is retained as the fallback. For the new plan (all `'3 min'`), every rest timer resolves to 180s.

---

## 3. Machine Settings Feature

A free-text setup note per machine, shared across every day that uses that exercise name, carried forward across workouts.

### Data model

Add to `UserProgress` (`src/types/index.ts`):

```ts
machineSettings: Record<string, string>; // exerciseName -> free-text note
```

- Default value: `{}` (added to `DEFAULT_PROGRESS` in `ProgressContext`).
- Stored inside the existing `sanctum-progress` localStorage blob → automatically included in export, import (via `{ ...DEFAULT_PROGRESS, ...parsed }`), and cleared by reset.
- Empty/whitespace-only notes are removed from the map (no empty keys persisted).
- Not snapshotted into `WorkoutLog` — it is a single living value per machine, not historical.

### Context API (`ProgressContext.tsx`)

```ts
getMachineSetting: (exerciseName: string) => string;   // '' if none
setMachineSetting: (exerciseName: string, note: string) => void;
```

`setMachineSetting` trims input; empty result deletes the key.

### UI (`ExerciseCard.tsx`)

A compact **⚙ Setup** row inside the exercise card:

- When a note exists: shows the gear icon + the note text, tappable to edit.
- When empty: a subtle "+ Add setup" affordance.
- Tapping enters an inline edit state (text input + save/cancel, or save-on-blur) that calls `setMachineSetting(exercise.name, value)`.
- Because the key is the exercise name, editing on one day updates it everywhere that machine appears.

The card receives the current note and an `onSetMachineSetting` (or reads context directly — implementation detail for the plan). Placement: near the top of the card body so it's visible whether expanded or collapsed; final exact placement decided during implementation to fit existing card layout.

---

## 4. Ripple Fixes

- **`Dashboard.tsx`** — "X of 6 this cycle" hardcodes 6. Change to `of {sanctumProgram.daysPerCycle}` (now 4).
- **`calendarProjection.ts`** — already derives `DAYS_PER_CYCLE` and `DAY_ABBREVS` from `sanctumProgram`, so projection and abbreviations auto-adjust to 4 days. No change needed beyond verification.
- **Existing history** — old logs store their own `dayNumber`/`dayName`, so History still renders them. They won't align to the new 4-day grid; this is expected and acceptable for a full replace.
- Scan for any other hardcoded `6` / `52` / old exercise-name references during implementation.

---

## 5. Testing

- **`program.test.ts`** — rewrite for the new plan: 4 days, exercise counts (7/7/7/8 = 29), names, categories, and the uniform `sets/reps/rest` values.
- **Rest parsing** — unit tests for `parseRestToSeconds` and `getRestSecondsForExercise` (covers `'3 min'`, `'90 sec'`, `'2 min'`, and fallback).
- **Machine settings** — `ProgressContext.test` cases for `getMachineSetting`/`setMachineSetting` (set, retrieve, trim, delete-on-empty, persistence, shared-by-name).
- **ExerciseCard** — test the setup row: empty state, displays saved note, edit flow calls setter.
- **Existing tests** — update any that assert 6 days, old day names, old exercise names, or "of 6" copy (e.g. `Dashboard.test`, `calendarProjection.test`, `Plan.test`).
- Run full suite + `tsc` + `vite build` to confirm green.

---

## Out of Scope (YAGNI)

- No program switcher / multiple selectable programs.
- No structured (labeled key/value) machine settings — free text only.
- No per-day machine settings — shared by name only.
- No migration of old workout history to the new day structure.
- No historical snapshot of machine settings into workout logs.
