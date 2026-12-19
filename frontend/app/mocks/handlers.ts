import { delay, http, HttpResponse } from "msw";

import type {
  Action,
  ActionStatus,
  DailyActionInstance,
  InstanceStatus,
  Profile,
  ProgressionType,
  RepetitiveAction,
  Routine,
  TimeGap,
} from "~/lib/models";
import { isDateKey, today } from "~/lib/dates";
import { isRepetitiveDue } from "~/lib/schedule";
import { db, getInstancesForDate, rescheduleInstance, resequence, resetDb, seedTemplates } from "./db";

/*
 * Stand-in for the Go API (backend/), used when VITE_USE_MOCKS=true.
 * Paths start with "*" so they match any origin, e.g. the API_URL loaders call.
 */
const API = "*/api";

type Body = Record<string, unknown>;

function error(status: number, message: string) {
  return HttpResponse.json({ error: { message } }, { status });
}

function notFound(what: string) {
  return error(404, `${what} not found`);
}

async function readBody(request: Request): Promise<Body | null> {
  try {
    const body = await request.json();
    return body && typeof body === "object" && !Array.isArray(body) ? (body as Body) : null;
  } catch {
    return null;
  }
}

function now() {
  return new Date().toISOString().replace(/\.\d{3}Z$/, "Z");
}

const isString = (v: unknown): v is string => typeof v === "string" && v.trim().length > 0;
const oneOf = <T extends string>(options: readonly T[], v: unknown): v is T =>
  options.includes(v as T);

const ACTION_STATUSES = ["active", "paused", "completed"] as const satisfies ActionStatus[];
const TIME_GAPS = ["daily", "weekly", "monthly"] as const satisfies TimeGap[];
const PROGRESSION_TYPES = ["on_after_another", "each_action_per_day"] as const satisfies ProgressionType[];
const INSTANCE_STATUSES = ["pending", "completed", "skipped", "rescheduled"] as const satisfies InstanceStatus[];

/**
 * Builds the mode-specific part of an action from a request body, falling back
 * to `current` for fields that weren't sent. Returns an error message on bad input.
 */
/** Drops a repeating action's open entries, from today on, that its schedule no longer lands on. */
function pruneUnscheduled(action: RepetitiveAction) {
  const movedHere = new Set(
    db.instances.filter((i) => i.action_id === action.action_id && i.rescheduled_to).map((i) => i.rescheduled_to),
  );
  db.instances = db.instances.filter(
    (i) =>
      i.action_id !== action.action_id ||
      i.status !== "pending" ||
      i.scheduled_date < today() ||
      movedHere.has(i.scheduled_date) ||
      isRepetitiveDue(action.repetitive_config, action.start_date, i.scheduled_date),
  );
}

function resolveModeConfig(
  body: Body,
  routineId: string,
  current?: Action,
): Pick<Action, "mode" | "repetitive_config" | "progressive_config"> | string {
  const mode = body.mode ?? current?.mode;

  if (mode === "repetitive") {
    const input = (body.repetitive_config ?? {}) as Body;
    const base = current?.repetitive_config;
    const time_gap = input.time_gap ?? base?.time_gap ?? "daily";
    const interval_value = input.interval_value ?? base?.interval_value ?? 1;
    if (!oneOf(TIME_GAPS, time_gap)) return `repetitive_config.time_gap must be one of ${TIME_GAPS.join(", ")}`;
    if (!Number.isInteger(interval_value) || (interval_value as number) < 1)
      return "repetitive_config.interval_value must be a positive integer";
    return {
      mode,
      repetitive_config: { time_gap, interval_value: interval_value as number },
      progressive_config: null,
    } as Pick<Action, "mode" | "repetitive_config" | "progressive_config">;
  }

  if (mode === "progressive") {
    const input = (body.progressive_config ?? {}) as Body;
    const base = current?.progressive_config;
    const lastOrder = Math.max(
      0,
      ...db.actions
        .filter((a) => a.routine_id === routineId && a.mode === "progressive")
        .map((a) => a.progressive_config!.sequence_order),
    );
    const sequence_order = input.sequence_order ?? base?.sequence_order ?? lastOrder + 1;
    const progression_type = input.progression_type ?? base?.progression_type ?? "on_after_another";
    if (!Number.isInteger(sequence_order) || (sequence_order as number) < 1)
      return "progressive_config.sequence_order must be a positive integer";
    if (!oneOf(PROGRESSION_TYPES, progression_type))
      return `progressive_config.progression_type must be one of ${PROGRESSION_TYPES.join(", ")}`;
    return {
      mode,
      repetitive_config: null,
      progressive_config: { sequence_order: sequence_order as number, progression_type },
    } as Pick<Action, "mode" | "repetitive_config" | "progressive_config">;
  }

  return 'mode must be "repetitive" or "progressive"';
}

/** The mock keeps one UTC profile; the real API keeps one per user. */
const profile: Omit<Profile, "today"> = {
  user_id: "00000000-0000-4000-8000-000000000000",
  user_name: "Mock User",
  timezone: "UTC",
  week_starts_on: 1,
};

export const handlers = [
  // -------------------------------------------------------------------------
  // Profile
  // -------------------------------------------------------------------------

  http.get(`${API}/profile`, () => HttpResponse.json({ ...profile, today: today() })),

  http.patch(`${API}/profile`, async ({ request }) => {
    // Accepted but ignored: the mock's dates stay in UTC.
    await readBody(request);
    return HttpResponse.json({ ...profile, today: today() });
  }),

  // -------------------------------------------------------------------------
  // Routines
  // -------------------------------------------------------------------------

  http.get(`${API}/routines`, async ({ request }) => {
    await delay();
    const category = new URL(request.url).searchParams.get("category");
    const routines = category ? db.routines.filter((r) => r.category === category) : db.routines;
    return HttpResponse.json(routines);
  }),

  http.post(`${API}/routines`, async ({ request }) => {
    await delay();
    const body = await readBody(request);
    if (!body || !isString(body.name)) return error(400, "name is required");

    const timestamp = now();
    const routine: Routine = {
      routine_id: crypto.randomUUID(),
      name: body.name.trim(),
      description: isString(body.description) ? body.description : "",
      category: isString(body.category) ? body.category : "General",
      is_paused: body.is_paused === true,
      created_at: timestamp,
      updated_at: timestamp,
    };
    db.routines.push(routine);
    return HttpResponse.json(routine, { status: 201 });
  }),

  http.get(`${API}/routines/:routineId`, async ({ params }) => {
    await delay();
    const routine = db.routines.find((r) => r.routine_id === params.routineId);
    return routine ? HttpResponse.json(routine) : notFound("Routine");
  }),

  http.patch(`${API}/routines/:routineId`, async ({ params, request }) => {
    await delay();
    const routine = db.routines.find((r) => r.routine_id === params.routineId);
    if (!routine) return notFound("Routine");
    const body = await readBody(request);
    if (!body) return error(400, "Request body must be a JSON object");
    if ("name" in body && !isString(body.name)) return error(400, "name cannot be empty");
    if ("is_paused" in body && typeof body.is_paused !== "boolean") return error(400, "is_paused must be a boolean");

    if (isString(body.name)) routine.name = body.name.trim();
    if (typeof body.description === "string") routine.description = body.description;
    if (isString(body.category)) routine.category = body.category;
    if (typeof body.is_paused === "boolean") routine.is_paused = body.is_paused;
    routine.updated_at = now();
    return HttpResponse.json(routine);
  }),

  http.delete(`${API}/routines/:routineId`, async ({ params }) => {
    await delay();
    const id = params.routineId;
    if (!db.routines.some((r) => r.routine_id === id)) return notFound("Routine");
    db.routines = db.routines.filter((r) => r.routine_id !== id);
    db.actions = db.actions.filter((a) => a.routine_id !== id);
    db.instances = db.instances.filter((i) => i.routine_id !== id);
    return new HttpResponse(null, { status: 204 });
  }),

  // -------------------------------------------------------------------------
  // Actions
  // -------------------------------------------------------------------------

  http.get(`${API}/routines/:routineId/actions`, async ({ params }) => {
    await delay();
    if (!db.routines.some((r) => r.routine_id === params.routineId)) return notFound("Routine");
    return HttpResponse.json(db.actions.filter((a) => a.routine_id === params.routineId));
  }),

  http.post(`${API}/routines/:routineId/actions`, async ({ params, request }) => {
    await delay();
    const routineId = params.routineId as string;
    if (!db.routines.some((r) => r.routine_id === routineId)) return notFound("Routine");
    const body = await readBody(request);
    if (!body || !isString(body.name)) return error(400, "name is required");
    const status = body.status ?? "active";
    if (!oneOf(ACTION_STATUSES, status)) return error(400, `status must be one of ${ACTION_STATUSES.join(", ")}`);
    const config = resolveModeConfig(body, routineId);
    if (typeof config === "string") return error(400, config);
    const start_date = body.start_date ?? today();
    if (!isDateKey(start_date)) return error(400, "start_date must be a YYYY-MM-DD date");

    const action = {
      action_id: crypto.randomUUID(),
      routine_id: routineId,
      name: body.name.trim(),
      status,
      ...config,
      start_date,
      created_at: now(),
    } as Action;
    db.actions.push(action);
    resequence(routineId, action.action_id);
    return HttpResponse.json(action, { status: 201 });
  }),

  http.get(`${API}/actions`, async () => {
    await delay();
    return HttpResponse.json(db.actions);
  }),

  http.get(`${API}/actions/:actionId`, async ({ params }) => {
    await delay();
    const action = db.actions.find((a) => a.action_id === params.actionId);
    return action ? HttpResponse.json(action) : notFound("Action");
  }),

  http.patch(`${API}/actions/:actionId`, async ({ params, request }) => {
    await delay();
    const index = db.actions.findIndex((a) => a.action_id === params.actionId);
    if (index === -1) return notFound("Action");
    const current = db.actions[index];
    const body = await readBody(request);
    if (!body) return error(400, "Request body must be a JSON object");
    if ("name" in body && !isString(body.name)) return error(400, "name cannot be empty");
    if ("status" in body && !oneOf(ACTION_STATUSES, body.status))
      return error(400, `status must be one of ${ACTION_STATUSES.join(", ")}`);
    const config = resolveModeConfig(body, current.routine_id, current);
    if (typeof config === "string") return error(400, config);
    const start_date = body.start_date ?? current.start_date;
    if (!isDateKey(start_date)) return error(400, "start_date must be a YYYY-MM-DD date");

    const updated = {
      ...current,
      ...config,
      start_date,
      name: isString(body.name) ? body.name.trim() : current.name,
      status: (body.status as ActionStatus | undefined) ?? current.status,
    } as Action;
    db.actions[index] = updated;
    resequence(updated.routine_id, updated.action_id);
    if (updated.mode === "repetitive") pruneUnscheduled(updated);
    return HttpResponse.json(db.actions[index]);
  }),

  http.delete(`${API}/actions/:actionId`, async ({ params }) => {
    await delay();
    const action = db.actions.find((a) => a.action_id === params.actionId);
    if (!action) return notFound("Action");
    db.actions = db.actions.filter((a) => a !== action);
    db.instances = db.instances.filter((i) => i.action_id !== action.action_id);
    resequence(action.routine_id);
    return new HttpResponse(null, { status: 204 });
  }),

  // -------------------------------------------------------------------------
  // Templates
  // -------------------------------------------------------------------------

  http.get(`${API}/templates`, async () => {
    await delay();
    return HttpResponse.json(seedTemplates());
  }),

  http.post(`${API}/templates/:templateId/apply`, async ({ params }) => {
    await delay();
    const template = seedTemplates().find((t) => t.template_id === params.templateId);
    if (!template) return notFound("Template");

    const timestamp = now();
    const routine: Routine = {
      routine_id: crypto.randomUUID(),
      name: template.name,
      description: template.description,
      category: template.category,
      is_paused: false,
      created_at: timestamp,
      updated_at: timestamp,
    };
    db.routines.push(routine);
    for (const action of template.actions) {
      db.actions.push({
        ...action,
        action_id: crypto.randomUUID(),
        routine_id: routine.routine_id,
        status: "active",
        start_date: today(),
        created_at: timestamp,
      } as Action);
    }
    return HttpResponse.json(routine, { status: 201 });
  }),

  // -------------------------------------------------------------------------
  // Daily checklist
  // -------------------------------------------------------------------------

  http.get(`${API}/daily-instances`, async ({ request }) => {
    await delay();
    const date = new URL(request.url).searchParams.get("date") ?? today();
    if (!isDateKey(date)) return error(400, "date must be formatted YYYY-MM-DD");
    return HttpResponse.json(getInstancesForDate(date));
  }),

  http.patch(`${API}/daily-instances/:instanceId`, async ({ params, request }) => {
    await delay();
    const instance = db.instances.find((i) => i.instance_id === params.instanceId);
    if (!instance) return notFound("Instance");
    const body = await readBody(request);
    if (!body || !oneOf(INSTANCE_STATUSES, body.status))
      return error(400, `status must be one of ${INSTANCE_STATUSES.join(", ")}`);

    const action = db.actions.find((a) => a.action_id === instance.action_id);
    const status: InstanceStatus = body.status;
    let moved: DailyActionInstance | null = null;

    if (status === "rescheduled") {
      const to = body.rescheduled_to;
      if (!isDateKey(to) || to <= instance.scheduled_date)
        return error(400, "rescheduled_to must be a YYYY-MM-DD date after scheduled_date");
      moved = rescheduleInstance(instance, to);
      instance.rescheduled_to = to;
    } else {
      instance.rescheduled_to = null;
    }

    instance.status = status;
    instance.completed_at = status === "completed" ? now() : null;

    // A progressive step is done once checked off, which unlocks the next one.
    if (action?.mode === "progressive") {
      if (status === "completed") action.status = "completed";
      else if (action.status === "completed") action.status = "active";
    }

    return HttpResponse.json({ instance, rescheduled_instance: moved });
  }),

  // -------------------------------------------------------------------------
  // Dev utilities
  // -------------------------------------------------------------------------

  http.post(`${API}/__reset`, async () => {
    resetDb();
    return new HttpResponse(null, { status: 204 });
  }),
];
