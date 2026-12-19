import { ArrowRight, Check, MoreHorizontal, SkipForward } from "lucide-react";
import { useId, useState } from "react";
import { Link, useFetcher } from "react-router";

import { Badge } from "~/components/ui/badge";
import { Button } from "~/components/ui/button";
import { Dialog } from "~/components/ui/dialog";
import { Field, Input } from "~/components/ui/field";
import { addDays, formatShortDate, relativeDayName } from "~/lib/dates";
import type { Action, DailyActionInstance, DateKey, InstanceStatus } from "~/lib/models";
import { describeSchedule } from "~/lib/schedule";
import { focusRing, tv } from "~/lib/tv";
import { prefetchHandlers } from "~/lib/queries";

export interface ChecklistEntry {
  instance: DailyActionInstance;
  action: Action;
  step: { index: number; total: number } | null;
}

/** Fetcher key per instance, so the screen can read pending check-offs for its progress. */
export const instanceFetcherKey = (id: string) => `instance:${id}`;

export const checklistItem = tv({
  slots: {
    root: "flex items-center gap-3 px-4 py-3",
    check: [
      "group grid size-10 shrink-0 cursor-pointer place-items-center rounded-full -m-2 disabled:cursor-not-allowed",
      focusRing,
    ],
    circle: [
      "grid size-6 place-items-center rounded-full border-2 transition-colors duration-150 motion-reduce:transition-none [&_svg]:size-3.5",
    ],
    body: "min-w-0 flex-1",
    name: "truncate text-sm font-medium transition-colors",
    meta: "mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-text-muted",
  },
  variants: {
    status: {
      pending: {
        circle: "border-border-strong text-transparent group-hover:border-accent group-disabled:border-border",
        name: "text-text-primary",
      },
      completed: {
        circle: "border-accent bg-accent text-text-inverse",
        name: "text-text-muted line-through decoration-text-disabled",
      },
      skipped: { circle: "border-dashed border-border-strong text-transparent", name: "text-text-muted" },
      rescheduled: { circle: "border-dashed border-border text-transparent", name: "text-text-muted" },
    },
  },
});

export function ChecklistItem({ entry, today }: { entry: ChecklistEntry; today: DateKey }) {
  const { instance, action, step } = entry;
  const fetcher = useFetcher({ key: instanceFetcherKey(instance.instance_id) });
  const [menuOpen, setMenuOpen] = useState(false);

  // Show the submitted status straight away; the server confirms it.
  const status = (fetcher.formData?.get("status") as InstanceStatus | null) ?? instance.status;
  const styles = checklistItem({ status });
  const isFuture = instance.scheduled_date > today;
  const canCheck = !isFuture && (status === "pending" || status === "completed");

  const submit = (fields: Record<string, string>) =>
    fetcher.submit({ instance_id: instance.instance_id, ...fields }, { method: "post" });

  return (
    <li className={styles.root()}>
      <button
        type="button"
        role="checkbox"
        aria-checked={status === "completed"}
        aria-label={`Mark "${action.name}" as done`}
        title={isFuture ? "You can check this off on the day" : undefined}
        disabled={!canCheck}
        onClick={() => submit({ status: status === "completed" ? "pending" : "completed" })}
        className={styles.check()}
      >
        <span className={styles.circle()}>
          <Check strokeWidth={3} />
        </span>
      </button>

      <div className={styles.body()}>
        <p className={styles.name()}>{action.name}</p>
        <div className={styles.meta()}>
          <span>{step ? `Step ${step.index} of ${step.total}` : describeSchedule(action)}</span>
          {status === "skipped" && (
            <>
              <Badge>Skipped</Badge>
              <button
                type="button"
                onClick={() => submit({ status: "pending" })}
                className="font-medium text-text-link hover:underline"
              >
                Undo
              </button>
            </>
          )}
          {status === "rescheduled" && instance.rescheduled_to && (
            <Link
              to={`/today?date=${instance.rescheduled_to}`}
              prefetch="intent"
              {...prefetchHandlers(`/today?date=${instance.rescheduled_to}`)}
              className="rounded-full"
            >
              <Badge tone="info">Moved to {formatShortDate(instance.rescheduled_to)}</Badge>
            </Link>
          )}
        </div>
      </div>

      {status === "pending" && (
        <Button intent="ghost" size="icon" aria-label={`More options for "${action.name}"`} onClick={() => setMenuOpen(true)}>
          <MoreHorizontal />
        </Button>
      )}

      <ItemMenu
        open={menuOpen}
        onClose={() => setMenuOpen(false)}
        name={action.name}
        scheduledDate={instance.scheduled_date}
        today={today}
        onSkip={() => submit({ status: "skipped" })}
        onMove={(to) => submit({ status: "rescheduled", rescheduled_to: to })}
      />
    </li>
  );
}

function ItemMenu({
  open,
  onClose,
  name,
  scheduledDate,
  today,
  onSkip,
  onMove,
}: {
  open: boolean;
  onClose: () => void;
  name: string;
  scheduledDate: DateKey;
  today: DateKey;
  onSkip: () => void;
  onMove: (to: DateKey) => void;
}) {
  const nextDay = addDays(scheduledDate, 1);
  const [customDate, setCustomDate] = useState(addDays(scheduledDate, 2));
  const dateId = useId();
  const run = (fn: () => void) => {
    fn();
    onClose();
  };

  return (
    <Dialog open={open} onClose={onClose} title={name} description="Not today? Skip it or move it to another day.">
      <div className="grid gap-2">
        <Button block size="lg" className="justify-start" onClick={() => run(onSkip)}>
          <SkipForward />
          Skip this time
        </Button>
        <Button block size="lg" className="justify-start" onClick={() => run(() => onMove(nextDay))}>
          <ArrowRight />
          Move to {relativeDayName(nextDay, today).toLowerCase()}
          <span className="ml-auto text-xs font-normal text-text-muted">{formatShortDate(nextDay)}</span>
        </Button>
      </div>
      <form
        className="flex items-end gap-2 border-t border-border-subtle pt-5"
        onSubmit={(event) => {
          event.preventDefault();
          if (customDate > scheduledDate) run(() => onMove(customDate));
        }}
      >
        <Field label="Or pick a date" htmlFor={dateId} className="flex-1">
          <Input
            id={dateId}
            type="date"
            min={nextDay}
            value={customDate}
            onChange={(event) => setCustomDate(event.target.value)}
            required
          />
        </Field>
        <Button type="submit" intent="primary" disabled={!(customDate > scheduledDate)}>
          Move
        </Button>
      </form>
    </Dialog>
  );
}
