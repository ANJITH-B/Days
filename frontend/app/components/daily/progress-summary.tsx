import { PartyPopper } from "lucide-react";

import { Text } from "~/components/ui/typography";
import { tv } from "~/lib/tv";

export const progress = tv({
  slots: {
    root: "mb-8 rounded-card border border-border p-4",
    row: "mb-3 flex items-baseline justify-between gap-2",
    track: "h-2 overflow-hidden rounded-full bg-surface-muted",
    bar: "h-full rounded-full bg-accent transition-[width] duration-300 motion-reduce:transition-none",
  },
  variants: {
    complete: {
      true: { root: "border-transparent bg-success-bg" },
    },
  },
});

export function ProgressSummary({ done, total }: { done: number; total: number }) {
  const complete = total > 0 && done === total;
  const styles = progress({ complete });
  const percent = total === 0 ? 0 : Math.round((done / total) * 100);

  return (
    <section aria-label="Progress" className={styles.root()}>
      <div className={styles.row()}>
        {complete ? (
          <Text tone="success" weight="medium" className="flex items-center gap-2">
            <PartyPopper aria-hidden className="size-4" />
            All done — nice work.
          </Text>
        ) : (
          <Text tone="primary" weight="medium">
            {done} of {total} done
          </Text>
        )}
        <Text size="xs" tone="muted" className="tabular-nums">
          {percent}%
        </Text>
      </div>
      <div
        role="progressbar"
        aria-valuemin={0}
        aria-valuemax={total}
        aria-valuenow={done}
        aria-label="Actions completed"
        className={styles.track()}
      >
        <div className={styles.bar()} style={{ width: `${percent}%` }} />
      </div>
    </section>
  );
}
