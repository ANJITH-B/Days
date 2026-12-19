import { data } from "react-router";

import { currentSession, signInHref } from "./auth/session";
import type {
  Action,
  DailyActionInstance,
  DateKey,
  InstanceStatus,
  Profile,
  Routine,
  RoutineTemplate,
} from "./models";
import { supabase } from "./supabase";

/** Base URL of the Go API (backend/). Fixed at build time, like every VITE_ variable. */
const API_URL = (import.meta.env.VITE_API_URL ?? "http://localhost:8080").replace(/\/+$/, "");

export class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

async function call<T>(path: string, init?: RequestInit): Promise<T> {
  const session = await currentSession();
  if (!session) throw new ApiError(401, "You're signed out");

  const response = await fetch(`${API_URL}/api${path}`, {
    ...init,
    headers: {
      "content-type": "application/json",
      accept: "application/json",
      authorization: `Bearer ${session.access_token}`,
    },
  });

  if (response.status === 401) {
    // The session is gone or was revoked: start over at sign-in.
    await supabase().auth.signOut({ scope: "local" });
    window.location.assign(signInHref(window.location.pathname + window.location.search));
  }
  if (response.status === 204) return undefined as T;

  const body = await response.json().catch(() => null);
  if (!response.ok) throw new ApiError(response.status, body?.error?.message ?? response.statusText);
  return body as T;
}

const send = <T>(method: string, path: string, body?: unknown) =>
  call<T>(path, { method, body: body === undefined ? undefined : JSON.stringify(body) });

/**
 * Typed client for the Go API. Every request carries the signed-in user's
 * Supabase access token, which the API verifies and uses to scope every query.
 * Screens read through the queries in ~/lib/queries, which cache these calls.
 */
export const api = {
  getProfile: () => call<Profile>("/profile"),
  updateProfile: (body: Partial<Pick<Profile, "user_name" | "timezone" | "week_starts_on">>) =>
    send<Profile>("PATCH", "/profile", body),

  listRoutines: () => call<Routine[]>("/routines"),
  getRoutine: (id: string) => call<Routine>(`/routines/${id}`),
  createRoutine: (body: Partial<Routine>) => send<Routine>("POST", "/routines", body),
  updateRoutine: (id: string, body: Partial<Routine>) => send<Routine>("PATCH", `/routines/${id}`, body),
  deleteRoutine: (id: string) => send<void>("DELETE", `/routines/${id}`),

  listTemplates: () => call<RoutineTemplate[]>("/templates"),
  /** Adds a copy of the template, with all its actions, to the user's routines. */
  applyTemplate: (templateId: string) => send<Routine>("POST", `/templates/${templateId}/apply`),

  listActions: (routineId: string) => call<Action[]>(`/routines/${routineId}/actions`),
  /** Every action the user has, across all routines, in one request. */
  listAllActions: () => call<Action[]>("/actions"),
  getAction: (id: string) => call<Action>(`/actions/${id}`),
  createAction: (routineId: string, body: Record<string, unknown>) =>
    send<Action>("POST", `/routines/${routineId}/actions`, body),
  updateAction: (id: string, body: Record<string, unknown>) => send<Action>("PATCH", `/actions/${id}`, body),
  deleteAction: (id: string) => send<void>("DELETE", `/actions/${id}`),

  listInstances: (date: DateKey) => call<DailyActionInstance[]>(`/daily-instances?date=${date}`),
  updateInstance: (id: string, body: { status: InstanceStatus; rescheduled_to?: DateKey }) =>
    send<{ instance: DailyActionInstance }>("PATCH", `/daily-instances/${id}`, body),
};

/** Turns an API 404 into a route 404 so the ErrorBoundary shows "not found". */
export async function or404<T>(promise: Promise<T>): Promise<T> {
  try {
    return await promise;
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) throw data(error.message, { status: 404 });
    throw error;
  }
}

/**
 * Runs a mutation and returns validation (400) and stale-record (404) errors
 * as action data, so the screen can show them inline instead of crashing.
 */
export async function attempt<T>(promise: Promise<T>): Promise<{ ok: true; value: T } | { ok: false; error: string }> {
  try {
    return { ok: true, value: await promise };
  } catch (error) {
    if (error instanceof ApiError && (error.status === 400 || error.status === 404))
      return { ok: false, error: error.message };
    throw error;
  }
}
