import { Check, ChevronRight, Pause, Repeat } from "lucide-react";
import { Link } from "react-router";

import { Badge } from "~/components/ui/badge";
import type { Action, ProgressiveAction, RepetitiveAction } from "~/lib/models";
import { describeRepetitive } from "~/lib/schedule";
import { focusRing, tv } from "~/lib/tv";
import { prefetchHandlers } from "~/lib/queries";

const actionHref = (action: Action) => `/routines/${action.routine_id}/actions/${action.action_id}`;

export const actionRow = tv({
  slots: {
    link: [
      "flex items-center gap-3 px-4 py-3 transition-colors duration-150 hover:bg-surface-hover motion-reduce:transition-none",
      focusRing,
      "focus-visible:-outline-offset-2",
    ],
    icon: "grid size-9 shrink-0 place-items-center rounded-md bg-surface-muted text-text-secondary [&_svg]:size-4",
    body: "min-w-0 flex-1",
    name: "truncate text-sm font-medium text-text-primary",
    meta: "text-xs text-text-muted",
    chevron: "size-4 shrink-0 text-text-muted",
  },
  variants: {
    paused: {
      true: { name: "text-text-secondary", icon: "text-text-muted" },
    },
  },
});

export function RepetitiveList({ actions }: { actions: RepetitiveAction[] }) {
  return (
    <ul className="divide-y divide-border-subtle overflow-hidden rounded-card border border-border">
      {actions.map((action) => {
        const styles = actionRow({ paused: action.status === "paused" });
        return (
          <li key={action.action_id}>
            <Link to={actionHref(action)} prefetch="intent" {...prefetchHandlers(actionHref(action))} className={styles.link()}>
              <span aria-hidden className={styles.icon()}>
                <Repeat />
              </span>
              <span className={styles.body()}>
                <span className={`block ${styles.name()}`}>{action.name}</span>
                <span className={`block ${styles.meta()}`}>{describeRepetitive(action.repetitive_config)}</span>
              </span>
              {action.status === "paused" && (
                <Badge>
                  <Pause aria-hidden className="size-3" />
                  Paused
                </Badge>
              )}
              <ChevronRight aria-hidden className={styles.chevron()} />
            </Link>
          </li>
        );
      })}
    </ul>
  );
}

export const sequence = tv({
  slots: {
    item: "relative",
    // Connector line between step markers.
    line: "absolute top-11 bottom-0 left-[1.875rem] w-px bg-border",
    link: [
      "relative flex items-center gap-3 rounded-md px-4 py-3 transition-colors duration-150 hover:bg-surface-hover motion-reduce:transition-none",
      focusRing,
    ],
    marker: "z-10 grid size-7 shrink-0 place-items-center rounded-full text-xs font-semibold tabular-nums [&_svg]:size-3.5",
    name: "min-w-0 flex-1 truncate text-sm",
  },
  variants: {
    state: {
      done: { marker: "bg-accent text-text-inverse", name: "text-text-muted line-through decoration-text-disabled" },
      current: { marker: "bg-primary text-primary-foreground ring-4 ring-primary/10", name: "font-medium text-text-primary" },
      upcoming: { marker: "border border-border-strong bg-surface text-text-secondary", name: "text-text-secondary" },
      paused: { marker: "border border-dashed border-border-strong bg-surface text-text-muted", name: "text-text-muted" },
    },
  },
});

/** Ordered steps of one progressive sequence, with the current step highlighted. */
export function ProgressSequence({ steps }: { steps: ProgressiveAction[] }) {
  const currentId = steps.find((s) => s.status === "active")?.action_id;

  return (
    <ol className="rounded-card border border-border py-1">
      {steps.map((step, i) => {
        const state =
          step.status === "completed" ? "done" : step.status === "paused" ? "paused" : step.action_id === currentId ? "current" : "upcoming";
        const styles = sequence({ state });
        return (
          <li key={step.action_id} className={styles.item()}>
            {i < steps.length - 1 && <span aria-hidden className={styles.line()} />}
            <Link to={actionHref(step)} prefetch="intent" {...prefetchHandlers(actionHref(step))} className={styles.link()}>
              <span aria-hidden className={styles.marker()}>
                {state === "done" ? <Check strokeWidth={3} /> : step.progressive_config.sequence_order}
              </span>
              <span className={styles.name()}>{step.name}</span>
              <span className="sr-only">
                , step {step.progressive_config.sequence_order}, {state}
              </span>
              {state === "current" && <Badge tone="info">Up next</Badge>}
              {state === "paused" && <Badge>Paused</Badge>}
            </Link>
          </li>
        );
      })}
    </ol>
  );
}
