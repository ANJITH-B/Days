import type {
  Action,
  DailyActionInstance,
  DateKey,
  ProgressiveAction,
  RepetitiveAction,
  Routine,
  RoutineTemplate,
} from "~/lib/models";
import { addDays, daysBetween, today } from "~/lib/dates";
import { bySequence, isRepetitiveDue } from "~/lib/schedule";

/*
 * In-memory mock database. Lives for the lifetime of the JS runtime, so the
 * dev server and the browser each hold their own copy, and both reset on reload.
 */

/** Seed timestamps are relative to now so the data looks current whenever it loads. */
function daysAgo(days: number): string {
  return `${addDays(today(), -days)}T00:00:00Z`;
}

// ---------------------------------------------------------------------------
// Seed data — fixed IDs so links stay valid across reloads and runtimes.
// ---------------------------------------------------------------------------

const ROUTINE = {
  learning: "6f1c2a4e-1b7d-4c1a-9f0e-2d3b4c5a6e01",
  fitness: "6f1c2a4e-1b7d-4c1a-9f0e-2d3b4c5a6e02",
  home: "6f1c2a4e-1b7d-4c1a-9f0e-2d3b4c5a6e03",
  spanish: "6f1c2a4e-1b7d-4c1a-9f0e-2d3b4c5a6e04",
};

function seedRoutines(): Routine[] {
  return [
    {
      routine_id: ROUTINE.learning,
      name: "Learning",
      description: "Daily self-improvement and skill development",
      category: "Personal Growth",
      is_paused: false,
      created_at: daysAgo(30),
      updated_at: daysAgo(30),
    },
    {
      routine_id: ROUTINE.fitness,
      name: "Fitness",
      description: "Build strength and endurance",
      category: "Health",
      is_paused: false,
      created_at: daysAgo(21),
      updated_at: daysAgo(3),
    },
    {
      routine_id: ROUTINE.home,
      name: "Home",
      description: "Keep the house running smoothly",
      category: "Chores",
      is_paused: false,
      created_at: daysAgo(60),
      updated_at: daysAgo(60),
    },
    {
      routine_id: ROUTINE.spanish,
      name: "Spanish",
      description: "Conversational Spanish practice",
      category: "Personal Growth",
      is_paused: true,
      created_at: daysAgo(90),
      updated_at: daysAgo(10),
    },
  ];
}

function repetitive(
  id: string,
  routine_id: string,
  name: string,
  time_gap: RepetitiveAction["repetitive_config"]["time_gap"],
  interval_value: number,
  createdDaysAgo: number,
  status: Action["status"] = "active",
): RepetitiveAction {
  return {
    action_id: id,
    routine_id,
    name,
    mode: "repetitive",
    status,
    repetitive_config: { time_gap, interval_value },
    progressive_config: null,
    start_date: daysAgo(createdDaysAgo).slice(0, 10),
    created_at: daysAgo(createdDaysAgo),
  };
}

function progressive(
  id: string,
  routine_id: string,
  name: string,
  sequence_order: number,
  progression_type: ProgressiveAction["progressive_config"]["progression_type"],
  createdDaysAgo: number,
  status: Action["status"] = "active",
): ProgressiveAction {
  return {
    action_id: id,
    routine_id,
    name,
    mode: "progressive",
    status,
    repetitive_config: null,
    progressive_config: { sequence_order, progression_type },
    start_date: daysAgo(createdDaysAgo).slice(0, 10),
    created_at: daysAgo(createdDaysAgo),
  };
}

function seedActions(): Action[] {
  const a = (n: number) => `9a8b7c6d-5e4f-4a3b-8c2d-1e0f2a3b4c${String(n).padStart(2, "0")}`;
  return [
    // Learning
    repetitive(a(1), ROUTINE.learning, "Read 10 pages", "daily", 1, 30),
    repetitive(a(2), ROUTINE.learning, "Review flashcards", "daily", 2, 30),
    repetitive(a(3), ROUTINE.learning, "Write a weekly reflection", "weekly", 1, 28),
    // A 7-lesson course: one lesson per day, started 3 days ago.
    ...[
      "TypeScript: basic types",
      "TypeScript: unions & narrowing",
      "TypeScript: generics",
      "TypeScript: utility types",
      "TypeScript: modules",
      "TypeScript: declaration files",
      "TypeScript: project setup",
    ].map((name, i) =>
      progressive(a(10 + i), ROUTINE.learning, name, i + 1, "each_action_per_day", 3, i < 3 ? "completed" : "active"),
    ),

    // Fitness
    repetitive(a(20), ROUTINE.fitness, "Stretch for 10 minutes", "daily", 1, 21),
    repetitive(a(21), ROUTINE.fitness, "Strength session", "weekly", 1, 21),
    // Couch-to-5K: the next step unlocks only after the previous one is done.
    progressive(a(22), ROUTINE.fitness, "Run 1 km", 1, "on_after_another", 21, "completed"),
    progressive(a(23), ROUTINE.fitness, "Run 2 km", 2, "on_after_another", 21),
    progressive(a(24), ROUTINE.fitness, "Run 3 km", 3, "on_after_another", 21),
    progressive(a(25), ROUTINE.fitness, "Run 5 km", 4, "on_after_another", 21),

    // Home
    repetitive(a(30), ROUTINE.home, "Water the plants", "daily", 3, 60),
    repetitive(a(31), ROUTINE.home, "Clean the kitchen", "weekly", 1, 60),
    repetitive(a(32), ROUTINE.home, "Pay rent", "monthly", 1, 60),
    repetitive(a(33), ROUTINE.home, "Change bed sheets", "weekly", 2, 60, "paused"),

    // Spanish (routine is paused)
    repetitive(a(40), ROUTINE.spanish, "Duolingo lesson", "daily", 1, 90),
  ];
}

/** The seed routines as templates, matching the Go API's catalog (backend/internal/templates). */
export function seedTemplates(): RoutineTemplate[] {
  const actions = seedActions();
  return seedRoutines().map((r) => ({
    template_id: r.name.toLowerCase(),
    name: r.name,
    description: r.description,
    category: r.category,
    actions: actions
      .filter((a) => a.routine_id === r.routine_id)
      .map(({ name, mode, repetitive_config, progressive_config }) => ({ name, mode, repetitive_config, progressive_config }) as RoutineTemplate["actions"][number]),
  }));
}

export const db = {
  routines: [] as Routine[],
  actions: [] as Action[],
  instances: [] as DailyActionInstance[],
};

export function resetDb() {
  db.routines = seedRoutines();
  db.actions = seedActions();
  db.instances = [];
}

resetDb();

// ---------------------------------------------------------------------------
// Scheduling — decides which actions belong on a given day.
// ---------------------------------------------------------------------------

/** Progressive actions due on `date` for one routine's sequence. */
function dueProgressive(actions: ProgressiveAction[], date: DateKey): ProgressiveAction[] {
  const due: ProgressiveAction[] = [];
  const byType = groupBy(actions, (a) => a.progressive_config.progression_type);

  // One step per day, in order, starting the day the sequence was created.
  const perDay = byType.get("each_action_per_day") ?? [];
  if (perDay.length > 0) {
    const sorted = perDay.sort(bySequence);
    const start = sorted.map((a) => a.start_date).sort()[0];
    const step = sorted[daysBetween(start, date)];
    if (step?.status === "active") due.push(step);
  }

  // Only the first unfinished step, and only from today on — past days can't
  // know what was "next" at the time.
  const sequential = byType.get("on_after_another") ?? [];
  if (sequential.length > 0 && date >= today()) {
    const next = [...sequential].sort(bySequence).find((a) => a.status !== "completed");
    if (next?.status === "active") due.push(next);
  }

  return due;
}

function groupBy<T, K>(items: T[], key: (item: T) => K): Map<K, T[]> {
  const groups = new Map<K, T[]>();
  for (const item of items) {
    const k = key(item);
    groups.set(k, [...(groups.get(k) ?? []), item]);
  }
  return groups;
}

function newInstance(action: Action, date: DateKey): DailyActionInstance {
  return {
    instance_id: crypto.randomUUID(),
    action_id: action.action_id,
    routine_id: action.routine_id,
    scheduled_date: date,
    status: "pending",
    rescheduled_to: null,
    completed_at: null,
  };
}

/**
 * Returns the checklist for `date`, creating any missing instances first.
 * Instances are generated lazily and kept, so check-offs stick.
 */
export function getInstancesForDate(date: DateKey): DailyActionInstance[] {
  const activeRoutineIds = new Set(db.routines.filter((r) => !r.is_paused).map((r) => r.routine_id));
  const candidates = db.actions.filter((a) => activeRoutineIds.has(a.routine_id));
  const existing = new Set(
    db.instances.filter((i) => i.scheduled_date === date).map((i) => i.action_id),
  );

  const due: Action[] = candidates.filter(
    (a): a is RepetitiveAction => a.mode === "repetitive" && a.status === "active" &&
      isRepetitiveDue(a.repetitive_config, a.start_date, date),
  );
  const progressiveByRoutine = groupBy(
    candidates.filter((a): a is ProgressiveAction => a.mode === "progressive"),
    (a) => a.routine_id,
  );
  for (const actions of progressiveByRoutine.values()) {
    due.push(...dueProgressive(actions, date));
  }

  for (const action of due) {
    if (!existing.has(action.action_id)) db.instances.push(newInstance(action, date));
  }

  // Hide paused routines entirely, and open items whose action was paused since.
  // Completed entries stay as history.
  const activeActionIds = new Set(candidates.filter((a) => a.status !== "paused").map((a) => a.action_id));
  return db.instances.filter(
    (i) =>
      i.scheduled_date === date &&
      activeRoutineIds.has(i.routine_id) &&
      (i.status === "completed" || activeActionIds.has(i.action_id)),
  );
}

/**
 * Renumbers each progressive sequence in a routine to 1…n. When two steps share
 * a position, `movedId` wins it, so inserting at position 2 pushes the old step 2 down.
 */
export function resequence(routineId: string, movedId?: string) {
  const progressive = db.actions.filter(
    (a): a is ProgressiveAction => a.routine_id === routineId && a.mode === "progressive",
  );
  for (const steps of groupBy(progressive, (a) => a.progressive_config.progression_type).values()) {
    steps
      .sort((a, b) => bySequence(a, b) || (a.action_id === movedId ? -1 : b.action_id === movedId ? 1 : 0))
      .forEach((a, i) => (a.progressive_config = { ...a.progressive_config, sequence_order: i + 1 }));
  }
}

/** Copies an instance onto another day as a fresh pending entry. */
export function rescheduleInstance(instance: DailyActionInstance, to: DateKey): DailyActionInstance {
  const already = db.instances.find((i) => i.action_id === instance.action_id && i.scheduled_date === to);
  if (already) return already;

  const action = db.actions.find((a) => a.action_id === instance.action_id)!;
  const moved = newInstance(action, to);
  db.instances.push(moved);
  return moved;
}
