import { QueryClient, queryOptions, type EnsureQueryDataOptions, type FetchQueryOptions, type QueryKey } from "@tanstack/react-query";
import { matchPath } from "react-router";

import { api, ApiError } from "./api";
import { isDateKey } from "./dates";
import type { DateKey } from "./models";

/*
 * Data flow: route clientLoaders make sure a screen's queries are in the cache
 * (`load`), screens read them with useSuspenseQuery, and clientActions mark
 * what they changed as invalid (`invalidate`). React Router re-runs the loaders
 * after every action, and `load` refetches whatever was invalidated.
 */

export const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      // Revisiting a screen within this window shows cached data with no request.
      staleTime: 30_000,
      // Client errors (not found, bad input, signed out) won't fix themselves.
      retry: (failures, error) => !(error instanceof ApiError && error.status < 500) && failures < 2,
    },
  },
});

export const queries = {
  // Includes `today` in the user's timezone; refreshed every few minutes so midnight rolls over.
  profile: () => queryOptions({ queryKey: ["profile"], queryFn: api.getProfile, staleTime: 5 * 60_000 }),
  templates: () => queryOptions({ queryKey: ["templates"], queryFn: api.listTemplates, staleTime: Infinity }),
  routines: () => queryOptions({ queryKey: ["routines"], queryFn: api.listRoutines }),
  routine: (id: string) => queryOptions({ queryKey: ["routines", id], queryFn: () => api.getRoutine(id) }),
  routineActions: (routineId: string) =>
    queryOptions({ queryKey: ["routine-actions", routineId], queryFn: () => api.listActions(routineId) }),
  actions: () => queryOptions({ queryKey: ["actions"], queryFn: api.listAllActions }),
  action: (id: string) => queryOptions({ queryKey: ["actions", id], queryFn: () => api.getAction(id) }),
  instances: (date: DateKey) =>
    queryOptions({ queryKey: ["instances", date], queryFn: () => api.listInstances(date) }),
};

/**
 * Makes sure a query is cached, for a clientLoader. Data changed by an action
 * is fetched fresh; data that's merely old is returned at once and refreshed
 * in the background (the screen updates when it arrives).
 */
export function load<T, K extends QueryKey>(query: EnsureQueryDataOptions<T, Error, T, K>): Promise<T> {
  if (queryClient.getQueryState(query.queryKey)?.isInvalidated) return queryClient.fetchQuery(query);
  return queryClient.ensureQueryData({ ...query, revalidateIfStale: true });
}

/** What each kind of change makes out of date. */
const AFFECTS = {
  // Checking off a progressive step also completes its action.
  instance: ["instances", "actions", "routine-actions"],
  action: ["actions", "routine-actions", "instances"],
  routine: ["routines", "instances"],
  // Creating, deleting or copying a routine touches everything under it.
  routineTree: ["routines", "actions", "routine-actions", "instances"],
  profile: ["profile", "instances"],
} as const;

/**
 * Marks data a change affected as out of date, for a clientAction. Nothing is
 * refetched here: the loaders React Router re-runs next fetch it, so a screen
 * that's being left (say, after a delete) never asks for data that's gone.
 */
export async function invalidate(change: keyof typeof AFFECTS) {
  await Promise.all(
    AFFECTS[change].map((key) => queryClient.invalidateQueries({ queryKey: [key], refetchType: "none" })),
  );
}

/**
 * Starts loading a screen's data before it's opened (on hover, focus or touch),
 * so the tap often finds it ready. Cached, still-fresh data isn't refetched.
 */
export function prefetchPath(href: string) {
  const url = new URL(href, window.location.origin);
  const { pathname } = url;
  const prefetch = <T, K extends QueryKey>(query: FetchQueryOptions<T, Error, T, K>) =>
    void queryClient.prefetchQuery(query);

  if (pathname === "/today") {
    const param = url.searchParams.get("date");
    const date = isDateKey(param) ? param : queryClient.getQueryData(queries.profile().queryKey)?.today;
    if (date) prefetch(queries.instances(date));
    prefetch(queries.routines());
    prefetch(queries.actions());
    return;
  }
  if (pathname === "/routines") {
    prefetch(queries.routines());
    prefetch(queries.actions());
    return;
  }
  if (pathname === "/routines/templates") {
    prefetch(queries.templates());
    prefetch(queries.routines());
    return;
  }
  if (pathname === "/routines/new") {
    prefetch(queries.routines());
    return;
  }
  const action = matchPath("/routines/:routineId/actions/:actionId", pathname);
  if (action) {
    const { routineId = "", actionId = "" } = action.params;
    prefetch(queries.routine(routineId));
    prefetch(queries.routineActions(routineId));
    if (actionId !== "new") prefetch(queries.action(actionId));
    return;
  }
  const routine = matchPath("/routines/:routineId", pathname);
  if (routine?.params.routineId) {
    prefetch(queries.routine(routine.params.routineId));
    prefetch(queries.routineActions(routine.params.routineId));
    prefetch(queries.routines());
  }
}

/** Event handlers that prefetch a link's screen; spread onto a Link. */
export function prefetchHandlers(to: unknown) {
  if (typeof to !== "string" || typeof window === "undefined") return {};
  const start = () => prefetchPath(to);
  return { onMouseEnter: start, onFocus: start, onTouchStart: start };
}
