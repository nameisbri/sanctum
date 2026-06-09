import { Program, Exercise, WorkoutDay } from '../types';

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
        { order: 5, name: 'Adduction Machine', category: 'legs', sets: 2, reps: '5-10', rest: '3 min', notes: '' },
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

export function getExercisesForDay(dayNumber: number): Exercise[] {
  const day = sanctumProgram.workoutDays.find(d => d.dayNumber === dayNumber);
  return day?.exercises ?? [];
}

export function getWorkoutDay(dayNumber: number): WorkoutDay | undefined {
  return sanctumProgram.workoutDays.find(d => d.dayNumber === dayNumber);
}

export function getRestTimerSeconds(category: Exercise['category']): number {
  switch (category) {
    case 'chest':
    case 'back':
    case 'legs':
      return 180;
    case 'shoulders':
      return 120;
    case 'biceps':
    case 'triceps':
    case 'abs':
      return 90;
  }
}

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
