import { CalendarOff } from "lucide-react";
import { useFetchers } from "react-router";

import { ChecklistItem, instanceFetcherKey, type ChecklistEntry } from "~/components/daily/checklist-item";
import { DayHeader } from "~/components/daily/day-header";
import { ProgressSummary } from "~/components/daily/progress-summary";
import { ButtonLink } from "~/components/ui/button";
import { EmptyState } from "~/components/ui/empty-state";
import { Heading, Text } from "~/components/ui/typography";
import { api, attempt } from "~/lib/api.server";
import { isDateKey, today as getToday } from "~/lib/dates";
import type { InstanceStatus, Routine } from "~/lib/models";
import { stepOf } from "~/lib/schedule";
import type { Route } from "./+types/today";

export const meta: Route.MetaFunction = () => [{ title: "Daily Actions · Days" }];

export async function loader({ request }: Route.LoaderArgs) {
  const client = api(request);
  const param = new URL(request.url).searchParams.get("date");
  const today = getToday();
  const date = isDateKey(param) ? param : today;

  const [instances, routines] = await Promise.all([client.listInstances(date), client.listRoutines()]);
  const actions = await client.listAllActions(routines);
  const actionById = new Map(actions.map((a) => [a.action_id, a]));

  // Group by routine, keeping the routine list's order.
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

  return { date, today, groups };
}

export async function action({ request }: Route.ActionArgs) {
  const form = await request.formData();
  const status = String(form.get("status")) as InstanceStatus;
  const rescheduledTo = form.get("rescheduled_to");

  return attempt(
    api(request).updateInstance(String(form.get("instance_id")), {
      status,
      ...(rescheduledTo ? { rescheduled_to: String(rescheduledTo) } : {}),
    }),
  );
}

export default function Today({ loaderData }: Route.ComponentProps) {
  const { date, today, groups } = loaderData;
  const entries = groups.flatMap((g) => g.entries);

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
