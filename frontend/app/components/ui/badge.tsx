import type { ComponentProps } from "react";

import { tv, type VariantProps } from "~/lib/tv";

/** Status pill. Colors carry meaning only — see the clean-minimal-design skill. */
export const badge = tv({
  slots: {
    base: "inline-flex h-6 items-center gap-1.5 rounded-full px-2 text-xs font-medium whitespace-nowrap",
    dot: "size-1.5 rounded-full",
  },
  variants: {
    tone: {
      neutral: { base: "bg-neutral-bg text-neutral-text", dot: "bg-neutral" },
      success: { base: "bg-success-bg text-success-text", dot: "bg-success" },
      warning: { base: "bg-warning-bg text-warning-text", dot: "bg-warning" },
      danger: { base: "bg-danger-bg text-danger-text", dot: "bg-danger" },
      info: { base: "bg-info-bg text-info-text", dot: "bg-info" },
    },
  },
  defaultVariants: {
    tone: "neutral",
  },
});

export function Badge({
  tone,
  dot = false,
  className,
  children,
  ...props
}: ComponentProps<"span"> & VariantProps<typeof badge> & { dot?: boolean }) {
  const styles = badge({ tone });
  return (
    <span className={styles.base({ class: className })} {...props}>
      {dot && <span aria-hidden className={styles.dot()} />}
      {children}
    </span>
  );
}

/** User-assigned category label. */
export const tag = tv({
  base: "inline-flex h-6 items-center rounded-sm px-2 text-xs font-medium whitespace-nowrap",
  variants: {
    color: {
      blue: "bg-tag-blue-bg text-tag-blue-text",
      green: "bg-tag-green-bg text-tag-green-text",
      yellow: "bg-tag-yellow-bg text-tag-yellow-text",
      red: "bg-tag-red-bg text-tag-red-text",
    },
  },
  defaultVariants: {
    color: "blue",
  },
});

const TAG_COLORS = ["blue", "green", "yellow", "red"] as const;

/** Stable color per label, so a category always looks the same. */
export function tagColorFor(value: string): (typeof TAG_COLORS)[number] {
  let hash = 0;
  for (const char of value) hash = (hash * 31 + char.charCodeAt(0)) | 0;
  return TAG_COLORS[Math.abs(hash) % TAG_COLORS.length];
}

export function Tag({ color, className, children, ...props }: Omit<ComponentProps<"span">, "color"> & VariantProps<typeof tag>) {
  const resolved = color ?? (typeof children === "string" ? tagColorFor(children) : undefined);
  return (
    <span className={tag({ color: resolved, class: className })} {...props}>
      {children}
    </span>
  );
}
