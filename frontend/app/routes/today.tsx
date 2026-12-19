import { useSuspenseQuery } from "@tanstack/react-query";
import { CalendarOff } from "lucide-react";
import { useMemo } from "react";
import { useFetchers, useLocation, useNavigation } from "react-router";

import { ChecklistItem, instanceFetcherKey, type ChecklistEntry } from "~/components/daily/checklist-item";
import { DayHeader } from "~/components/daily/day-header";
import { ProgressSummary } from "~/components/daily/progress-summary";
import { ChecklistBodySkeleton, useDelayedFlag } from "~/components/layout/route-skeletons";
import { SkeletonRegion } from "~/components/ui/skeleton";
import { ButtonLink } from "~/components/ui/button";
import { EmptyState } from "~/components/ui/empty-state";
import { Heading, Text } from "~/components/ui/typography";
import { api, attempt } from "~/lib/api";
import { isDateKey } from "~/lib/dates";
import type { Action, DailyActionInstance, InstanceStatus, Routine } from "~/lib/models";
import { invalidate, load, queries } from "~/lib/queries";
import { stepOf } from "~/lib/schedule";
import type { Route } from "./+types/today";

export const meta: Route.MetaFunction = () => [{ title: "Daily Actions · Days" }];

export async function clientLoader({ request }: Route.ClientLoaderArgs) {
  const param = new URL(request.url).searchParams.get("date");
  // "Today" is the user's, in their timezone, not this device's clock.
  const { today } = await load(queries.profile());
  const date = isDateKey(param) ? param : today;
  await Promise.all([load(queries.instances(date)), load(queries.routines()), load(queries.actions())]);
  return { date, today };
}

export async function clientAction({ request }: Route.ClientActionArgs) {
  const form = await request.formData();
  const status = String(form.get("status")) as InstanceStatus;
  const rescheduledTo = form.get("rescheduled_to");

  const result = await attempt(
    api.updateInstance(String(form.get("instance_id")), {
      status,
      ...(rescheduledTo ? { rescheduled_to: String(rescheduledTo) } : {}),
    }),
  );
  await invalidate("instance");
  return result;
}

/** The day's entries grouped by routine, in the routine list's order. */
function groupByRoutine(instances: DailyActionInstance[], routines: Routine[], actions: Action[]) {
  const actionById = new Map(actions.map((a) => [a.action_id, a]));
  const groups: { routine: Routine; entries: ChecklistEntry[] }[] = [];
  for (const routine of routines) {
    const entries = instances
      .filter((i) => i.routine_id === routine.routine_id && actionById.has(i.action_id))
      .map((instance) => {
        const action = actionById.get(instance.action_id)!;
        return { instance, action, step: action.mode === "progressive" ? stepOf(action, actions) : null };
      });
    if (entries.length > 0) groups.push({ routine, entries });
  }
  return groups;
}

/** The day being opened, while switching days on this screen. */
function usePendingDate(today: string): string | null {
  const navigation = useNavigation();
  const { search } = useLocation();
  if (navigation.state !== "loading" || navigation.location.pathname !== "/today" || navigation.location.search === search) {
    return null;
  }
  const param = new URLSearchParams(navigation.location.search).get("date");
  return isDateKey(param) ? param : today;
}

export default function Today({ loaderData }: Route.ComponentProps) {
  const { date, today } = loaderData;
  const { data: instances } = useSuspenseQuery(queries.instances(date));
  const { data: routines } = useSuspenseQuery(queries.routines());
  const { data: actions } = useSuspenseQuery(queries.actions());
  const groups = useMemo(() => groupByRoutine(instances, routines, actions), [instances, routines, actions]);
  const entries = groups.flatMap((g) => g.entries);
  const pendingDate = usePendingDate(today);
  const showPending = useDelayedFlag(pendingDate !== null);

  // Count in-flight check-offs so the progress bar moves with the tap.
  const pending = new Map(
    useFetchers()
      .filter((f) => f.formData?.has("instance_id"))
      .map((f) => [f.key, f.formData!.get("status") as InstanceStatus]),
  );
  const statusOf = (entry: ChecklistEntry) =>
    pending.get(instanceFetcherKey(entry.instance.instance_id)) ?? entry.instance.status;
  const counted = entries.filter((e) => !["skipped", "rescheduled"].includes(statusOf(e)));
  const done = counted.filter((e) => statusOf(e) === "completed").length;

  if (showPending && pendingDate) {
    return (
      <>
        <DayHeader date={pendingDate} today={today} />
        <SkeletonRegion label="Loading day">
          <ChecklistBodySkeleton />
        </SkeletonRegion>
      </>
    );
  }

  return (
    <>
      <DayHeader date={date} today={today} />

      {entries.length === 0 ? (
        <EmptyState
          icon={<CalendarOff />}
          title="Nothing scheduled"
          description="No actions fall on this day. Add actions to a routine to fill your checklist."
          action={
            <ButtonLink to="/routines" intent="secondary">
              Go to routines
            </ButtonLink>
          }
        />
      ) : (
        <>
          <ProgressSummary done={done} total={counted.length} />
          <div className="space-y-8">
            {groups.map(({ routine, entries }) => (
              <section key={routine.routine_id} aria-labelledby={`group-${routine.routine_id}`} className="space-y-3">
                <div className="flex items-baseline justify-between px-1">
                  <Heading size="eyebrow" as="h2" id={`group-${routine.routine_id}`}>
                    {routine.name}
                  </Heading>
                  <Text size="xs" tone="muted" className="tabular-nums">
                    {entries.filter((e) => statusOf(e) === "completed").length}/{entries.length}
                  </Text>
                </div>
                <ul className="divide-y divide-border-subtle rounded-card border border-border">
                  {entries.map((entry) => (
                    <ChecklistItem key={entry.instance.instance_id} entry={entry} today={today} />
                  ))}
                </ul>
              </section>
            ))}
          </div>
        </>
      )}
    </>
  );
}
