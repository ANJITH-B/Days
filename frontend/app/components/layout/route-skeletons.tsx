import { useEffect, useState } from "react";
import { matchPath } from "react-router";

import { Skeleton, SkeletonRegion } from "~/components/ui/skeleton";

/*
 * Loading layouts, one per kind of screen. The app shell shows the one for the
 * page being opened while its data loads, so a tap gets an instant response.
 * Shapes and spacing follow the real screens so nothing jumps when data lands.
 */

/** True once `active` has stayed true for `delay` ms, so quick loads don't flash a skeleton. */
export function useDelayedFlag(active: boolean, delay = 150): boolean {
  const [shown, setShown] = useState(false);
  useEffect(() => {
    if (!active) {
      setShown(false);
      return;
    }
    const timer = setTimeout(() => setShown(true), delay);
    return () => clearTimeout(timer);
  }, [active, delay]);
  return active && shown;
}

/** The skeleton for a path inside the app shell, or null if it has none. */
export function RouteSkeleton({ pathname }: { pathname: string }) {
  if (pathname === "/today" || pathname === "/") return <TodaySkeleton />;
  if (pathname === "/routines") return <RoutinesSkeleton />;
  if (matchPath("/routines/:routineId/actions/:actionId", pathname) || pathname.endsWith("/new")) {
    return <FormSkeleton />;
  }
  if (pathname === "/routines/templates") return <TemplatesSkeleton />;
  if (matchPath("/routines/:routineId", pathname)) return <RoutineDetailSkeleton />;
  return null;
}

function BackLinkSkeleton() {
  return (
    <div className="mb-4 flex h-10 items-center md:mb-6">
      <Skeleton shape="line" className="w-24" />
    </div>
  );
}

function PageTitleSkeleton({ subtitle = true }: { subtitle?: boolean }) {
  return (
    <div className="space-y-2">
      <Skeleton className="h-8 w-44" />
      {subtitle && <Skeleton shape="line" className="w-32" />}
    </div>
  );
}

// ---------------------------------------------------------------------------
// Daily Actions
// ---------------------------------------------------------------------------

function TodaySkeleton() {
  return (
    <SkeletonRegion label="Loading your day">
      <header className="mb-6 space-y-4 md:mb-8">
        <div className="flex items-end justify-between gap-4">
          <PageTitleSkeleton />
          <div className="flex gap-1">
            <Skeleton className="size-10" />
            <Skeleton className="size-10" />
          </div>
        </div>
        <div className="grid grid-cols-7 gap-1">
          {Array.from({ length: 7 }, (_, i) => (
            <div key={i} className="flex flex-col items-center gap-1 py-2">
              <Skeleton className="h-3 w-3" />
              <Skeleton shape="circle" className="size-8" />
              <span className="size-1" />
            </div>
          ))}
        </div>
      </header>
      <ChecklistBodySkeleton />
    </SkeletonRegion>
  );
}

/** The checklist below the day header: progress card and two routine groups. */
export function ChecklistBodySkeleton() {
  return (
    <>
      <div className="mb-8 rounded-card border border-border p-4">
        <div className="mb-3 flex justify-between">
          <Skeleton shape="line" className="w-28" />
          <Skeleton shape="line" className="w-8" />
        </div>
        <Skeleton className="h-2 rounded-full" />
      </div>
      <div className="space-y-8">
        {[3, 2].map((rows, group) => (
          <section key={group} className="space-y-3">
            <div className="flex justify-between px-1">
              <Skeleton className="h-3 w-20" />
              <Skeleton className="h-3 w-6" />
            </div>
            <ul className="divide-y divide-border-subtle rounded-card border border-border">
              {Array.from({ length: rows }, (_, i) => (
                <li key={i} className="flex items-center gap-3 px-4 py-3">
                  <Skeleton shape="circle" className="size-6" />
                  <div className="flex-1 space-y-2">
                    <Skeleton shape="line" className={i % 2 ? "w-1/2" : "w-2/3"} />
                    <Skeleton className="h-3 w-20" />
                  </div>
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </>
  );
}

// ---------------------------------------------------------------------------
// Routines
// ---------------------------------------------------------------------------

function RoutineRowsSkeleton({ rows }: { rows: number }) {
  return (
    <ul className="divide-y divide-border-subtle overflow-hidden rounded-card border border-border">
      {Array.from({ length: rows }, (_, i) => (
        <li key={i} className="flex items-center gap-4 px-4 py-4">
          <div className="flex-1 space-y-2">
            <Skeleton shape="line" className={i % 2 ? "w-28" : "w-36"} />
            <Skeleton className="h-3.5 w-3/5" />
            <div className="flex items-center gap-2 pt-1">
              <Skeleton className="h-6 w-20 rounded-sm" />
              <Skeleton className="h-3 w-14" />
            </div>
          </div>
        </li>
      ))}
    </ul>
  );
}

function RoutinesSkeleton() {
  return (
    <SkeletonRegion label="Loading routines">
      <div className="mb-6 flex items-end justify-between gap-4 md:mb-8">
        <PageTitleSkeleton />
        <Skeleton className="h-10 w-36" />
      </div>
      <RoutineRowsSkeleton rows={4} />
    </SkeletonRegion>
  );
}

function RoutineDetailSkeleton() {
  return (
    <SkeletonRegion label="Loading routine">
      <BackLinkSkeleton />
      <PageTitleSkeleton />
      <div className="mt-6 divide-y divide-border-subtle rounded-card border border-border px-4">
        {[0, 1, 2].map((i) => (
          <div key={i} className="flex min-h-14 items-center justify-between gap-4 py-2">
            <Skeleton shape="line" className="w-20" />
            <Skeleton shape="line" className="w-24" />
          </div>
        ))}
      </div>
      <div className="mt-10 space-y-6">
        <div className="flex items-center justify-between">
          <Skeleton className="h-5 w-24" />
          <Skeleton className="h-8 w-28" />
        </div>
        <ul className="divide-y divide-border-subtle rounded-card border border-border">
          {[0, 1, 2].map((i) => (
            <li key={i} className="flex items-center gap-3 px-4 py-3">
              <Skeleton className="size-9" />
              <div className="flex-1 space-y-2">
                <Skeleton shape="line" className={i % 2 ? "w-1/3" : "w-1/2"} />
                <Skeleton className="h-3 w-20" />
              </div>
            </li>
          ))}
        </ul>
      </div>
    </SkeletonRegion>
  );
}

function TemplatesSkeleton() {
  return (
    <SkeletonRegion label="Loading templates">
      <BackLinkSkeleton />
      <div className="mb-8">
        <PageTitleSkeleton />
      </div>
      <div className="space-y-4">
        {[4, 3].map((lines, i) => (
          <div key={i} className="space-y-4 rounded-card border border-border p-5">
            <div className="flex justify-between">
              <Skeleton shape="line" className="w-28" />
              <Skeleton className="h-6 w-24 rounded-sm" />
            </div>
            <div className="space-y-2">
              {Array.from({ length: lines }, (_, j) => (
                <Skeleton key={j} className="h-3.5" />
              ))}
            </div>
          </div>
        ))}
      </div>
    </SkeletonRegion>
  );
}

/** New and edit forms: routine, action. */
function FormSkeleton() {
  return (
    <SkeletonRegion>
      <BackLinkSkeleton />
      <div className="mb-8">
        <PageTitleSkeleton />
      </div>
      <div className="space-y-6">
        {[0, 1, 2].map((i) => (
          <div key={i} className="space-y-2">
            <Skeleton className="h-3.5 w-20" />
            <Skeleton className={i === 0 ? "h-12" : "h-10"} />
          </div>
        ))}
      </div>
    </SkeletonRegion>
  );
}
