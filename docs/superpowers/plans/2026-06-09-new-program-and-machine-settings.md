# New 4-Day Program + Machine Settings Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Replace the 6-day program with a new 4-day Upper/Lower/Push/Pull plan, and add per-machine free-text setup notes that carry forward across workouts.

**Architecture:** Program is static data in `src/data/program.ts`; swapping it out auto-propagates through helpers and the calendar projection (which already derive day count from `sanctumProgram`). Rest timing becomes data-driven from each exercise's `rest` string. Machine settings live as a `Record<exerciseName, note>` map on `UserProgress` in the existing `sanctum-progress` localStorage blob, exposed via `ProgressContext` and edited inline in `ExerciseCard`.

**Tech Stack:** React 18 + TypeScript, Vite, Tailwind, Vitest + Testing Library, lucide-react.

---

## File Structure

- `src/types/index.ts` — add `machineSettings` to `UserProgress`.
- `src/contexts/ProgressContext.tsx` — default value + `getMachineSetting`/`setMachineSetting`.
- `src/data/program.ts` — new `workoutDays`, `daysPerCycle: 4`, new `parseRestToSeconds` + `getRestSecondsForExercise` helpers (keep `getRestTimerSeconds` as fallback).
- `src/data/program.test.ts` — rewrite for the new plan + rest-helper tests.
- `src/pages/Workout.tsx` — use `getRestSecondsForExercise`; pass machine-setting props to `ExerciseCard`.
- `src/components/ExerciseCard.tsx` — `⚙ Setup` row (inline edit) + collapsed indicator + 2 new props.
- `src/components/ExerciseCard.test.tsx` — default props + setup-row tests.
- `src/pages/Dashboard.tsx` — "of 6" → `of {sanctumProgram.daysPerCycle}`.
- `src/contexts/ProgressContext.test.tsx` — machine-settings tests.
- Program-coupled test fixups: `src/pages/Dashboard.test.tsx`, `src/services/calendarProjection.test.ts`, `src/components/WorkoutPreview.test.tsx`.

---

## Task 1: Machine settings data model + context API

**Files:**
- Modify: `src/types/index.ts:63-71` (`UserProgress`)
- Modify: `src/contexts/ProgressContext.tsx`
- Test: `src/contexts/ProgressContext.test.tsx`

- [ ] **Step 1: Add the field to the type**

In `src/types/index.ts`, add `machineSettings` to the `UserProgress` interface (after `restDays`):

```ts
export interface UserProgress {
  currentCycle: number;
  cycleStartDate: string;
  deloadIntervalWeeks: number;
  lastDeloadDate?: string;
  isDeloadWeek: boolean;
  workoutLogs: WorkoutLog[];
  restDays: string[];
  machineSettings: Record<string, string>; // exerciseName -> free-text setup note
}
```

- [ ] **Step 2: Write failing context tests**

Append to `src/contexts/ProgressContext.test.tsx` (inside the top-level `describe('ProgressContext', ...)`):

```ts
describe('machine settings', () => {
  it('returns empty string for an unset machine', () => {
    const { result } = renderHook(() => useProgress(), { wrapper });
    expect(result.current.getMachineSetting('Pec Fly Machine')).toBe('');
  });

  it('saves and retrieves a setting by exercise name', () => {
    const { result } = renderHook(() => useProgress(), { wrapper });
    act(() => {
      result.current.setMachineSetting('Pec Fly Machine', 'seat 4 · back tilt 2');
    });
    expect(result.current.getMachineSetting('Pec Fly Machine')).toBe('seat 4 · back tilt 2');
  });

  it('trims whitespace when saving', () => {
    const { result } = renderHook(() => useProgress(), { wrapper });
    act(() => {
      result.current.setMachineSetting('Leg Extensions', '  pad low  ');
    });
    expect(result.current.getMachineSetting('Leg Extensions')).toBe('pad low');
  });

  it('deletes the key when saving an empty/whitespace note', () => {
    const { result } = renderHook(() => useProgress(), { wrapper });
    act(() => {
      result.current.setMachineSetting('Hack Squat', 'depth 3');
    });
    act(() => {
      result.current.setMachineSetting('Hack Squat', '   ');
    });
    expect(result.current.getMachineSetting('Hack Squat')).toBe('');
    expect(result.current.progress.machineSettings).not.toHaveProperty('Hack Squat');
  });

  it('shares a setting across all days by name', () => {
    const { result } = renderHook(() => useProgress(), { wrapper });
    act(() => {
      result.current.setMachineSetting('Ab Crunch Machine', 'level 5');
    });
    // Same name read from anywhere returns the same value
    expect(result.current.getMachineSetting('Ab Crunch Machine')).toBe('level 5');
  });
});
```

- [ ] **Step 3: Run tests to verify they fail**

Run: `npx vitest run src/contexts/ProgressContext.test.tsx`
Expected: FAIL — `getMachineSetting`/`setMachineSetting` are not functions.

- [ ] **Step 4: Implement in ProgressContext**

In `src/contexts/ProgressContext.tsx`:

(a) Add to `DEFAULT_PROGRESS` (after `restDays: []`):

```ts
  restDays: [],
  machineSettings: {},
```

(b) Add to the `ProgressContextType` interface (after `removeRestDay`):

```ts
  getMachineSetting: (exerciseName: string) => string;
  setMachineSetting: (exerciseName: string, note: string) => void;
```

(c) Add the implementations (after `removeRestDay`'s `useCallback`):

```ts
  const getMachineSetting = useCallback((exerciseName: string): string => {
    return progress.machineSettings?.[exerciseName] ?? '';
  }, [progress.machineSettings]);

  const setMachineSetting = useCallback((exerciseName: string, note: string) => {
    setProgress(prev => {
      const trimmed = note.trim();
      const next = { ...(prev.machineSettings ?? {}) };
      if (trimmed) {
        next[exerciseName] = trimmed;
      } else {
        delete next[exerciseName];
      }
      return { ...prev, machineSettings: next };
    });
  }, []);
```

(d) Add both to the provider `value={{ ... }}` object (after `removeRestDay,`):

```ts
      removeRestDay,
      getMachineSetting,
      setMachineSetting,
```

- [ ] **Step 5: Run tests to verify they pass**

Run: `npx vitest run src/contexts/ProgressContext.test.tsx`
Expected: PASS (all, including existing tests).

- [ ] **Step 6: Commit**

```bash
git add src/types/index.ts src/contexts/ProgressContext.tsx src/contexts/ProgressContext.test.tsx
git commit -m "feat: add per-machine setup notes to progress state"
```

---

## Task 2: Data-driven rest helpers

**Files:**
- Modify: `src/data/program.ts` (add helpers; keep `getRestTimerSeconds`)
- Test: `src/data/program.test.ts`

- [ ] **Step 1: Write failing helper tests**

Append to `src/data/program.test.ts` (and add the helper names to the import on line 2 — see Task 3 which rewrites this file; if doing Task 2 first, update the import line to include `parseRestToSeconds, getRestSecondsForExercise`):

```ts
import { parseRestToSeconds, getRestSecondsForExercise } from './program';
import type { Exercise } from '../types';

describe('parseRestToSeconds', () => {
  it('parses minutes', () => {
    expect(parseRestToSeconds('3 min')).toBe(180);
    expect(parseRestToSeconds('2 min')).toBe(120);
  });
  it('parses seconds', () => {
    expect(parseRestToSeconds('90 sec')).toBe(90);
  });
  it('is whitespace/case tolerant', () => {
    expect(parseRestToSeconds('  3 MIN ')).toBe(180);
  });
  it('returns null for unparseable input', () => {
    expect(parseRestToSeconds('whenever')).toBeNull();
    expect(parseRestToSeconds('')).toBeNull();
  });
});

describe('getRestSecondsForExercise', () => {
  const base: Exercise = {
    order: 1, name: 'X', category: 'biceps', sets: 2, reps: '5-10', rest: '3 min', notes: '',
  };
  it('uses the parsed rest field when valid', () => {
    expect(getRestSecondsForExercise({ ...base, rest: '3 min' })).toBe(180);
  });
  it('falls back to the category map when rest is unparseable', () => {
    // biceps category -> 90s fallback
    expect(getRestSecondsForExercise({ ...base, rest: 'n/a' })).toBe(90);
  });
});
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `npx vitest run src/data/program.test.ts`
Expected: FAIL — `parseRestToSeconds`/`getRestSecondsForExercise` not exported.

- [ ] **Step 3: Implement the helpers**

Append to `src/data/program.ts` (after `getRestTimerSeconds`, keeping that function as-is):

```ts
/**
 * Parse a human rest string like '3 min' or '90 sec' into seconds.
 * Returns null when the string can't be parsed.
 */
export function parseRestToSeconds(rest: string): number | null {
  const match = rest.trim().match(/^(\d+(?:\.\d+)?)\s*(min|sec)/i);
  if (!match) return null;
  const value = parseFloat(match[1]);
  return match[2].toLowerCase() === 'min' ? Math.round(value * 60) : Math.round(value);
}

/**
 * Rest seconds for an exercise: prefer its own `rest` field, fall back to
 * the category-based default.
 */
export function getRestSecondsForExercise(exercise: Exercise): number {
  const parsed = parseRestToSeconds(exercise.rest);
  return parsed ?? getRestTimerSeconds(exercise.category);
}
```

- [ ] **Step 4: Run tests to verify they pass**

Run: `npx vitest run src/data/program.test.ts`
Expected: the two new `describe` blocks PASS. (The old `sanctumProgram` assertions still pass here — they are rewritten in Task 3.)

- [ ] **Step 5: Commit**

```bash
git add src/data/program.ts src/data/program.test.ts
git commit -m "feat: add data-driven rest parsing helpers"
```

---

## Task 3: Replace program data + fix all program-coupled tests

**Files:**
- Modify: `src/data/program.ts:3-103` (replace `sanctumProgram`)
- Rewrite: `src/data/program.test.ts` (the `sanctumProgram`/`getExercisesForDay`/`getWorkoutDay` blocks)
- Modify: `src/pages/Dashboard.tsx:67`
- Modify: `src/pages/Dashboard.test.tsx:111-113`
- Modify: `src/services/calendarProjection.test.ts:272`
- Modify: `src/components/WorkoutPreview.test.tsx` (lines listed below)

- [ ] **Step 1: Replace the program definition**

In `src/data/program.ts`, replace the `sanctumProgram` object (the `export const sanctumProgram: Program = { ... };`) with:

```ts
export const sanctumProgram: Program = {
  programName: 'Sanctum',
  daysPerCycle: 4,
  deloadIntervalWeeks: 5,
  workoutDays: [
    // Day 1: Upper
    {
      dayNumber: 1,
      name: 'Upper',
      exercises: [
        { order: 1, name: 'Incline Machine Press', category: 'chest', sets: 2, reps: '5-10', rest: '3 min', notes: '' },
        { order: 2, name: 'Wide Grip Lat Pulldown', category: 'back', sets: 2, reps: '5-10', rest: '3 min', notes: '' },
        { order: 3, name: 'Pec Fly Machine', category: 'chest', sets: 2, reps: '5-10', rest: '3 min', notes: '' },
        { order: 4, name: 'Chest Supported Machine Rows w/ Pronated Grip', category: 'back', sets: 2, reps: '5-10', rest: '3 min', notes: '' },
        { order: 5, name: 'Seated Machine OHP', category: 'shoulders', sets: 2, reps: '5-10', rest: '3 min', notes: '' },
        { order: 6, name: 'Seated Hammer Dumbbell Curls', category: 'biceps', sets: 2, reps: '5-10', rest: '3 min', notes: '' },
        { order: 7, name: 'Weighted Dips', category: 'triceps', sets: 2, reps: '5-10', rest: '3 min', notes: '' },
      ],
    },
    // Day 2: Lower
    {
      dayNumber: 2,
      name: 'Lower',
      exercises: [
        { order: 1, name: 'Leg Extensions', category: 'legs', sets: 2, reps: '5-10', rest: '3 min', notes: '' },
        { order: 2, name: 'Seated Leg Curls', category: 'legs', sets: 2, reps: '5-10', rest: '3 min', notes: '' },
        { order: 3, name: 'Pendulum Squats', category: 'legs', sets: 2, reps: '5-10', rest: '3 min', notes: '' },
        { order: 4, name: '45 Degree Extensions', category: 'legs', sets: 2, reps: '5-10', rest: '3 min', notes: '' },
        { order: 5, name: 'ADduction Machine', category: 'legs', sets: 2, reps: '5-10', rest: '3 min', notes: '' },
        { order: 6, name: 'Standing Calf Press', category: 'legs', sets: 2, reps: '5-10', rest: '3 min', notes: '' },
        { order: 7, name: 'Ab Crunch Machine', category: 'abs', sets: 2, reps: '5-10', rest: '3 min', notes: '' },
      ],
    },
    // Day 3: Push
    {
      dayNumber: 3,
      name: 'Push',
      exercises: [
        { order: 1, name: 'Seated Machine Press', category: 'chest', sets: 2, reps: '5-10', rest: '3 min', notes: '' },
        { order: 2, name: 'Seated Low to High Cable Flys', category: 'chest', sets: 2, reps: '5-10', rest: '3 min', notes: '' },
        { order: 3, name: 'Pec Fly Machine', category: 'chest', sets: 2, reps: '5-10', rest: '3 min', notes: '' },
        { order: 4, name: 'Seated Machine OHP', category: 'shoulders', sets: 2, reps: '5-10', rest: '3 min', notes: '' },
        { order: 5, name: 'Cuffed Single Arm Cable Lateral Raises', category: 'shoulders', sets: 2, reps: '5-10', rest: '3 min', notes: '', perSide: true },
        { order: 6, name: 'Single Arm Tricep Pushdowns', category: 'triceps', sets: 2, reps: '5-10', rest: '3 min', notes: '', perSide: true },
        { order: 7, name: 'Dip Machine', category: 'triceps', sets: 2, reps: '5-10', rest: '3 min', notes: '' },
      ],
    },
    // Day 4: Pull
    {
      dayNumber: 4,
      name: 'Pull',
      exercises: [
        { order: 1, name: 'Chest Supported Machine Rows w/ Pronated Grip', category: 'back', sets: 2, reps: '5-10', rest: '3 min', notes: '' },
        { order: 2, name: 'Single Arm Lat Pulldown', category: 'back', sets: 2, reps: '5-10', rest: '3 min', notes: '', perSide: true },
        { order: 3, name: 'Chest Supported Machine Rows W/ Neutral Grip', category: 'back', sets: 2, reps: '5-10', rest: '3 min', notes: '' },
        { order: 4, name: 'Neutral Grip Wide Lat Pulldown', category: 'back', sets: 2, reps: '5-10', rest: '3 min', notes: '' },
        { order: 5, name: 'Rear Delt Fly Machine', category: 'shoulders', sets: 2, reps: '5-10', rest: '3 min', notes: '' },
        { order: 6, name: 'Single Arm Preacher Curls', category: 'biceps', sets: 2, reps: '5-10', rest: '3 min', notes: '', perSide: true },
        { order: 7, name: 'Seated Dumbbell Curls Neutral Grip W/ Upper Arm Support', category: 'biceps', sets: 2, reps: '5-10', rest: '3 min', notes: '' },
        { order: 8, name: 'Ab Crunch Machine', category: 'abs', sets: 2, reps: '5-10', rest: '3 min', notes: '' },
      ],
    },
  ],
};
```

- [ ] **Step 2: Rewrite the program test assertions**

In `src/data/program.test.ts`, replace the `describe('sanctumProgram', ...)`, `describe('getExercisesForDay', ...)`, and `describe('getWorkoutDay', ...)` blocks with the following (leave the `getRestTimerSeconds`, `parseRestToSeconds`, and `getRestSecondsForExercise` blocks intact). Ensure the top import line reads:
`import { sanctumProgram, getExercisesForDay, getWorkoutDay, getRestTimerSeconds, parseRestToSeconds, getRestSecondsForExercise } from './program';`

```ts
describe('sanctumProgram', () => {
  it('has 4 workout days', () => {
    expect(sanctumProgram.workoutDays).toHaveLength(4);
  });

  it('has daysPerCycle set to 4', () => {
    expect(sanctumProgram.daysPerCycle).toBe(4);
  });

  it('has default deloadIntervalWeeks of 5', () => {
    expect(sanctumProgram.deloadIntervalWeeks).toBe(5);
  });

  it('has correct day names', () => {
    const names = sanctumProgram.workoutDays.map(d => d.name);
    expect(names).toEqual(['Upper', 'Lower', 'Push', 'Pull']);
  });

  it('has correct exercise counts per day', () => {
    const counts = sanctumProgram.workoutDays.map(d => d.exercises.length);
    expect(counts).toEqual([7, 7, 7, 8]);
  });

  it('has 29 total exercises across all days', () => {
    const total = sanctumProgram.workoutDays.reduce((sum, d) => sum + d.exercises.length, 0);
    expect(total).toBe(29);
  });

  it('all exercises have 2 sets', () => {
    sanctumProgram.workoutDays.forEach(day => {
      day.exercises.forEach(exercise => {
        expect(exercise.sets).toBe(2);
      });
    });
  });

  it('all exercises have 5-10 reps', () => {
    sanctumProgram.workoutDays.forEach(day => {
      day.exercises.forEach(exercise => {
        expect(exercise.reps).toBe('5-10');
      });
    });
  });

  it('all exercises rest 3 min', () => {
    sanctumProgram.workoutDays.forEach(day => {
      day.exercises.forEach(exercise => {
        expect(exercise.rest).toBe('3 min');
      });
    });
  });

  it('has correct perSide exercises', () => {
    const perSideExercises: string[] = [];
    sanctumProgram.workoutDays.forEach(day => {
      day.exercises.forEach(ex => {
        if (ex.perSide) perSideExercises.push(ex.name);
      });
    });
    expect(perSideExercises).toEqual([
      'Cuffed Single Arm Cable Lateral Raises',
      'Single Arm Tricep Pushdowns',
      'Single Arm Lat Pulldown',
      'Single Arm Preacher Curls',
    ]);
  });
});

describe('getExercisesForDay', () => {
  it('returns exercises for a valid day', () => {
    const exercises = getExercisesForDay(1);
    expect(exercises).toHaveLength(7);
    expect(exercises[0].name).toBe('Incline Machine Press');
  });

  it('returns empty array for invalid day', () => {
    expect(getExercisesForDay(5)).toEqual([]);
    expect(getExercisesForDay(0)).toEqual([]);
  });
});

describe('getWorkoutDay', () => {
  it('returns workout day for valid day number', () => {
    const day = getWorkoutDay(4);
    expect(day).toBeDefined();
    expect(day!.name).toBe('Pull');
    expect(day!.exercises).toHaveLength(8);
  });

  it('returns undefined for invalid day number', () => {
    expect(getWorkoutDay(5)).toBeUndefined();
  });
});
```

- [ ] **Step 3: Update Dashboard copy**

In `src/pages/Dashboard.tsx`, line 67 currently reads:

```tsx
            <span className="text-sanctum-300 font-medium">{completedThisCycle}</span> of 6 this cycle
```

Replace with:

```tsx
            <span className="text-sanctum-300 font-medium">{completedThisCycle}</span> of {sanctumProgram.daysPerCycle} this cycle
```

(`sanctumProgram` is already imported in `Dashboard.tsx`.)

- [ ] **Step 4: Update Dashboard test copy**

In `src/pages/Dashboard.test.tsx` (around lines 111-113), update the test name and matcher from `of 6` to `of 4`:

```ts
  it('shows 0 of 4 this cycle when no workouts completed for current cycle', () => {
    renderDashboard();
    const cycleEl = screen.getByText(/of 4 this cycle/);
    expect(cycleEl).toBeInTheDocument();
  });
```

(Keep the surrounding lines of that test as-is; only the title and the regex change. If the body differs slightly, only change `of 6` → `of 4`.)

- [ ] **Step 5: Update calendarProjection test**

In `src/services/calendarProjection.test.ts`, line 272:

```ts
    expect(result.nextWorkout!.dayName).toBe('Pull');
```

Replace with:

```ts
    expect(result.nextWorkout!.dayName).toBe('Upper');
```

- [ ] **Step 6: Update WorkoutPreview test**

In `src/components/WorkoutPreview.test.tsx` make these edits (Day 1 is now **Upper** with **7** exercises):

(a) Lines 54-56 ("renders day name and exercises for Day 1"):

```ts
    expect(screen.getByText(/Day 1 — Upper/)).toBeInTheDocument();
    expect(screen.getByText('Incline Machine Press')).toBeInTheDocument();
    expect(screen.getByText('Weighted Dips')).toBeInTheDocument();
```

(b) Lines 61-63 ("renders all exercises for the day"):

```ts
    // Day 1 (Upper) has 7 exercises
    const items = screen.getAllByRole('listitem');
    expect(items).toHaveLength(7);
```

(c) Line 76 ("shows sets and reps"):

```ts
    const setsReps = screen.getAllByText(/2 × 5-10/);
```

(d) Line 81 comment ("shows /side indicator") — Day 4 is now Pull which has perSide exercises; the assertion still holds. Update the comment only:

```ts
    renderPreview(4); // Day 4 (Pull) has Single Arm Lat Pulldown with perSide
```

(e) Lines 85-88 ("shows exercise notes when present") — no exercise in the new plan has notes. **Delete this entire `it(...)` block.**

(f) Line 105 (ARIA aria-label):

```ts
    expect(dialog).toHaveAttribute('aria-label', 'Upper preview');
```

(g) Lines 135-162 ("shows last session data when available") — update the mock log so the exercise name matches a real Day-1 exercise. Change `dayName: 'Pull'` → `dayName: 'Upper'` and `exerciseName: 'ISO High Row'` → `exerciseName: 'Incline Machine Press'`. Keep the `135 / 8` set values and the final `expect(screen.getByText('Last: 135 lb × 8'))` assertion unchanged.

- [ ] **Step 7: Run the affected suites**

Run: `npx vitest run src/data/program.test.ts src/pages/Dashboard.test.tsx src/services/calendarProjection.test.ts src/components/WorkoutPreview.test.tsx`
Expected: PASS. If any other assertion references an old exercise/day name, fix it to the new plan equivalent and re-run.

- [ ] **Step 8: Run the full suite to catch stragglers**

Run: `npx vitest run`
Expected: PASS. Investigate and fix any remaining failures caused by the program swap (most other test files use mock log literals and should be unaffected).

- [ ] **Step 9: Commit**

```bash
git add src/data/program.ts src/data/program.test.ts src/pages/Dashboard.tsx src/pages/Dashboard.test.tsx src/services/calendarProjection.test.ts src/components/WorkoutPreview.test.tsx
git commit -m "feat: replace 6-day program with 4-day Upper/Lower/Push/Pull plan"
```

---

## Task 4: Use data-driven rest in the Workout screen

**Files:**
- Modify: `src/pages/Workout.tsx:5` (import) and `:201-203` (rest duration)

- [ ] **Step 1: Update the import**

In `src/pages/Workout.tsx` line 5, change:

```ts
import { getExercisesForDay, getWorkoutDay, getRestTimerSeconds } from '../data/program';
```

to:

```ts
import { getExercisesForDay, getWorkoutDay, getRestSecondsForExercise } from '../data/program';
```

- [ ] **Step 2: Use the new helper**

In `src/pages/Workout.tsx`, in `handleSetToggle` (around lines 201-203), change:

```ts
      const exercise = exercises[exerciseIndex];
      const duration = exercise ? getRestTimerSeconds(exercise.category) : 90;
```

to:

```ts
      const exercise = exercises[exerciseIndex];
      const duration = exercise ? getRestSecondsForExercise(exercise) : 90;
```

- [ ] **Step 3: Typecheck + full suite**

Run: `npx tsc --noEmit`
Expected: no errors (no remaining references to `getRestTimerSeconds` in `Workout.tsx`).
Run: `npx vitest run`
Expected: PASS.

- [ ] **Step 4: Commit**

```bash
git add src/pages/Workout.tsx
git commit -m "feat: drive rest timer from exercise rest field"
```

---

## Task 5: Machine setup row in ExerciseCard

**Files:**
- Modify: `src/components/ExerciseCard.tsx`
- Test: `src/components/ExerciseCard.test.tsx`

- [ ] **Step 1: Add props to the interface and component signature**

In `src/components/ExerciseCard.tsx`, add to `ExerciseCardProps` (after `onRestDismiss`):

```ts
  machineSetting: string;
  onSetMachineSetting: (note: string) => void;
```

Add them to the destructured params of `ExerciseCard` (after `onRestDismiss,`):

```ts
  machineSetting,
  onSetMachineSetting,
```

- [ ] **Step 2: Import the gear icon**

Change line 2:

```ts
import { ChevronDown, ChevronUp, MessageSquare } from 'lucide-react';
```

to:

```ts
import { ChevronDown, ChevronUp, MessageSquare, Settings } from 'lucide-react';
```

- [ ] **Step 3: Add a collapsed-state indicator**

In the collapsed header meta row, immediately after the `{exercise.sets} × {exercise.reps}` span block (after the closing `</span>` near line 107, before the `{!isExpanded && lastExerciseData ...}` block), add:

```tsx
            {!isExpanded && machineSetting && (
              <span className="text-xs text-sanctum-500 flex items-center gap-1 truncate" title={`Setup: ${machineSetting}`}>
                <Settings size={10} className="flex-shrink-0" />
                <span className="truncate">{machineSetting}</span>
              </span>
            )}
```

- [ ] **Step 4: Render the setup row at the top of expanded content**

In the expanded content block, immediately after the opening `<div className="px-4 pb-4 animate-fade-in">` (line 130), insert:

```tsx
          <MachineSetupRow
            setting={machineSetting}
            onSave={onSetMachineSetting}
            exerciseName={displayName}
          />
```

- [ ] **Step 5: Add the MachineSetupRow sub-component**

At the end of `src/components/ExerciseCard.tsx` (after the `SetRow` function), add:

```tsx
// --- MachineSetupRow sub-component ---

interface MachineSetupRowProps {
  setting: string;
  onSave: (note: string) => void;
  exerciseName: string;
}

function MachineSetupRow({ setting, onSave, exerciseName }: MachineSetupRowProps) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(setting);

  const startEdit = () => { setDraft(setting); setEditing(true); };
  const commit = () => { onSave(draft); setEditing(false); };
  const cancel = () => { setDraft(setting); setEditing(false); };

  if (editing) {
    return (
      <div className="mb-4 flex items-center gap-2">
        <Settings size={14} className="text-sanctum-500 flex-shrink-0" />
        <input
          type="text"
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') commit();
            if (e.key === 'Escape') cancel();
          }}
          placeholder="e.g. seat 4 · back tilt 2"
          aria-label={`Machine setup for ${exerciseName}`}
          className="flex-1 bg-sanctum-800 border border-sanctum-700 rounded-lg px-3 py-2 text-sm text-sanctum-200 placeholder:text-sanctum-600 focus:outline-none focus:border-blood-500/50 min-w-0"
          autoFocus
        />
        <button
          onClick={commit}
          className="text-xs text-blood-400 border border-blood-800/30 rounded-lg px-3 py-2.5 min-h-[44px] hover:bg-blood-900/20 transition-colors"
        >
          Save
        </button>
        <button
          onClick={cancel}
          className="text-xs text-sanctum-400 border border-sanctum-700 rounded-lg px-3 py-2.5 min-h-[44px] hover:border-sanctum-500 transition-colors"
        >
          Cancel
        </button>
      </div>
    );
  }

  return (
    <button
      onClick={startEdit}
      className="mb-4 flex items-center gap-2 text-xs min-h-[44px] py-2 w-full text-left transition-colors hover:text-sanctum-300"
      aria-label={`Edit machine setup for ${exerciseName}`}
    >
      <Settings size={14} className="text-sanctum-500 flex-shrink-0" />
      {setting ? (
        <span className="font-mono text-sanctum-300 truncate">Setup: {setting}</span>
      ) : (
        <span className="text-sanctum-500">+ Add setup</span>
      )}
    </button>
  );
}
```

- [ ] **Step 6: Update test default props + add setup-row tests**

In `src/components/ExerciseCard.test.tsx`, add the two new props to `createDefaultProps` return object (after `previousWorkout: null,`):

```ts
    previousWorkout: null,
    machineSetting: '',
    onSetMachineSetting: vi.fn(),
    ...overrides,
```

Then add a new `describe` block inside `describe('ExerciseCard', ...)`:

```ts
  describe('machine setup', () => {
    it('shows "+ Add setup" when no setting and expanded', () => {
      render(<ExerciseCard {...createDefaultProps({ isExpanded: true })} />);
      expect(screen.getByText('+ Add setup')).toBeInTheDocument();
    });

    it('shows the saved setting when expanded', () => {
      render(<ExerciseCard {...createDefaultProps({ isExpanded: true, machineSetting: 'seat 4 · back 2' })} />);
      expect(screen.getByText('Setup: seat 4 · back 2')).toBeInTheDocument();
    });

    it('shows a collapsed indicator when a setting exists', () => {
      render(<ExerciseCard {...createDefaultProps({ isExpanded: false, machineSetting: 'seat 4' })} />);
      expect(screen.getByText('seat 4')).toBeInTheDocument();
    });

    it('saves an edited setting', async () => {
      const onSetMachineSetting = vi.fn();
      render(<ExerciseCard {...createDefaultProps({ isExpanded: true, onSetMachineSetting })} />);
      await userEvent.click(screen.getByText('+ Add setup'));
      const input = screen.getByLabelText(/Machine setup for/);
      await userEvent.type(input, 'pad low');
      await userEvent.click(screen.getByRole('button', { name: 'Save' }));
      expect(onSetMachineSetting).toHaveBeenCalledWith('pad low');
    });
  });
```

- [ ] **Step 7: Run the ExerciseCard suite**

Run: `npx vitest run src/components/ExerciseCard.test.tsx`
Expected: PASS (new tests + existing tests with the added default props).

- [ ] **Step 8: Commit**

```bash
git add src/components/ExerciseCard.tsx src/components/ExerciseCard.test.tsx
git commit -m "feat: add machine setup row to exercise card"
```

---

## Task 6: Wire machine settings into the Workout screen + final verification

**Files:**
- Modify: `src/pages/Workout.tsx:23` (context destructure) and `:407-429` (ExerciseCard props)

- [ ] **Step 1: Pull the context methods**

In `src/pages/Workout.tsx`, line 23, change:

```ts
  const { progress, addWorkoutLog, getLastWorkoutForDay } = useProgress();
```

to:

```ts
  const { progress, addWorkoutLog, getLastWorkoutForDay, getMachineSetting, setMachineSetting } = useProgress();
```

- [ ] **Step 2: Pass props to ExerciseCard**

In the `exercises.map(...)` render, add these two props to `<ExerciseCard ... />` (after `onRestDismiss={handleRestDismiss}`):

```tsx
              machineSetting={getMachineSetting(exercise.name)}
              onSetMachineSetting={(note) => setMachineSetting(exercise.name, note)}
```

- [ ] **Step 3: Typecheck**

Run: `npx tsc --noEmit`
Expected: no errors.

- [ ] **Step 4: Full test suite**

Run: `npx vitest run`
Expected: PASS (all files).

- [ ] **Step 5: Production build**

Run: `npm run build`
Expected: `tsc` clean + Vite build succeeds.

- [ ] **Step 6: Manual smoke test**

Run: `npm run dev`, then:
- Dashboard shows 4 day-cards: Upper / Lower / Push / Pull, and "0 of 4 this cycle".
- Open a workout, expand an exercise, add a setup note (e.g. "seat 4"), complete it, finish the workout.
- Start a *different* day that uses the same machine (e.g. Pec Fly Machine on Upper & Push, or Ab Crunch Machine on Lower & Pull) and confirm the setup note carries over.
- Confirm rest timer reads 3:00 on set completion.
- Settings → Export, confirm the JSON includes `machineSettings`.

- [ ] **Step 7: Commit**

```bash
git add src/pages/Workout.tsx
git commit -m "feat: wire per-machine setup notes into workout screen"
```

---

## Self-Review Notes

- **Spec coverage:** §1 new program → Task 3; §2 data-driven rest → Tasks 2 & 4; §3 machine settings (data/context/UI) → Tasks 1, 5, 6; §4 ripples (Dashboard copy, projection auto-adjust, history intact) → Task 3; §5 testing → distributed across all tasks + Task 6 full verification.
- **Type consistency:** `getMachineSetting`/`setMachineSetting` and props `machineSetting`/`onSetMachineSetting` are used identically in Tasks 1, 5, 6. `parseRestToSeconds`/`getRestSecondsForExercise` consistent across Tasks 2 & 4.
- **Out of scope (unchanged):** no program switcher, no structured settings, no per-day keying, no history migration, no settings snapshot into logs.
