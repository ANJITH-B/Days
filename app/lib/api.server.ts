import { data } from "react-router";

import type { Action, DailyActionInstance, DateKey, InstanceStatus, Routine } from "./models";

export class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

/**
 * Typed client for the `/api` endpoints, for use in loaders and actions.
 * Server-side fetch needs absolute URLs, so requests resolve against the
 * incoming request's origin.
 */
export function api(request: Request) {
  async function call<T>(path: string, init?: RequestInit): Promise<T> {
    const response = await fetch(new URL(`/api${path}`, request.url), {
      ...init,
      headers: { "content-type": "application/json", accept: "application/json" },
    });
    if (response.status === 204) return undefined as T;

    const body = await response.json().catch(() => null);
    if (!response.ok) throw new ApiError(response.status, body?.error?.message ?? response.statusText);
    return body as T;
  }

  const send = <T>(method: string, path: string, body?: unknown) =>
    call<T>(path, { method, body: body === undefined ? undefined : JSON.stringify(body) });

  return {
    listRoutines: () => call<Routine[]>("/routines"),
    getRoutine: (id: string) => call<Routine>(`/routines/${id}`),
    createRoutine: (body: Partial<Routine>) => send<Routine>("POST", "/routines", body),
    updateRoutine: (id: string, body: Partial<Routine>) => send<Routine>("PATCH", `/routines/${id}`, body),
    deleteRoutine: (id: string) => send<void>("DELETE", `/routines/${id}`),

    listActions: (routineId: string) => call<Action[]>(`/routines/${routineId}/actions`),
    getAction: (id: string) => call<Action>(`/actions/${id}`),
    createAction: (routineId: string, body: Record<string, unknown>) =>
      send<Action>("POST", `/routines/${routineId}/actions`, body),
    updateAction: (id: string, body: Record<string, unknown>) => send<Action>("PATCH", `/actions/${id}`, body),
    deleteAction: (id: string) => send<void>("DELETE", `/actions/${id}`),

    /** Every routine's actions, fetched in parallel. */
    listAllActions: async (routines: Routine[]) =>
      (await Promise.all(routines.map((r) => call<Action[]>(`/routines/${r.routine_id}/actions`)))).flat(),

    listInstances: (date: DateKey) => call<DailyActionInstance[]>(`/daily-instances?date=${date}`),
    updateInstance: (id: string, body: { status: InstanceStatus; rescheduled_to?: DateKey }) =>
      send<{ instance: DailyActionInstance }>("PATCH", `/daily-instances/${id}`, body),
  };
}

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
