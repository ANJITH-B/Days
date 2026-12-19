import { ChevronRight, Pause } from "lucide-react";
import { Link } from "react-router";

import { Badge, Tag } from "~/components/ui/badge";
import type { Routine } from "~/lib/models";
import { focusRing, tv } from "~/lib/tv";
import { prefetchHandlers } from "~/lib/queries";

export const routineRow = tv({
  slots: {
    link: [
      "flex items-center gap-4 px-4 py-4 transition-colors duration-150 hover:bg-surface-hover motion-reduce:transition-none",
      focusRing,
      "focus-visible:-outline-offset-2",
    ],
    body: "min-w-0 flex-1 space-y-1",
    titleRow: "flex items-center gap-2",
    name: "truncate text-base font-medium text-text-primary",
    description: "truncate text-sm text-text-secondary",
    meta: "flex flex-wrap items-center gap-2 pt-1",
    count: "text-xs text-text-muted",
    chevron: "size-5 shrink-0 text-text-muted",
  },
  variants: {
    paused: {
      true: { name: "text-text-secondary", description: "text-text-muted" },
    },
  },
});

/** Preview-friendly: renders without a link when `to` is omitted. */
export function RoutineRow({
  routine,
  actionCount,
  to,
}: {
  routine: Pick<Routine, "name" | "description" | "category" | "is_paused">;
  actionCount: number;
  to?: string;
}) {
  const styles = routineRow({ paused: routine.is_paused });
  const content = (
    <>
      <div className={styles.body()}>
        <div className={styles.titleRow()}>
          <p className={styles.name()}>{routine.name || "Untitled routine"}</p>
          {routine.is_paused && (
            <Badge>
              <Pause aria-hidden className="size-3" />
              Paused
            </Badge>
          )}
        </div>
        {routine.description && <p className={styles.description()}>{routine.description}</p>}
        <div className={styles.meta()}>
          {routine.category && <Tag>{routine.category}</Tag>}
          <span className={styles.count()}>
            {actionCount} {actionCount === 1 ? "action" : "actions"}
          </span>
        </div>
      </div>
      <ChevronRight aria-hidden className={styles.chevron()} />
    </>
  );

  return to ? (
    <Link to={to} prefetch="intent" {...prefetchHandlers(to)} className={styles.link()}>
      {content}
    </Link>
  ) : (
    <div className={styles.link({ class: "hover:bg-transparent" })}>{content}</div>
  );
}
