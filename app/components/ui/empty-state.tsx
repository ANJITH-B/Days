import type { ReactNode } from "react";

import { tv } from "~/lib/tv";
import { Heading, Text } from "./typography";

export const emptyState = tv({
  slots: {
    root: "flex flex-col items-center rounded-card border border-dashed border-border-dashed px-6 py-12 text-center",
    icon: "mb-4 grid size-12 place-items-center rounded-full bg-surface-muted text-text-muted [&_svg]:size-6",
    action: "mt-5",
  },
});

export function EmptyState({
  icon,
  title,
  description,
  action,
}: {
  icon?: ReactNode;
  title: string;
  description?: string;
  action?: ReactNode;
}) {
  const styles = emptyState();
  return (
    <div className={styles.root()}>
      {icon && <div className={styles.icon()}>{icon}</div>}
      <Heading size="item" as="p">
        {title}
      </Heading>
      {description && <Text className="mt-1 max-w-xs">{description}</Text>}
      {action && <div className={styles.action()}>{action}</div>}
    </div>
  );
}
