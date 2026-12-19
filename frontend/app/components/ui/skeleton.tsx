import type { ReactNode } from "react";

import { tv } from "~/lib/tv";

/** A placeholder block in the shape of content that's still loading. */
export const skeleton = tv({
  base: "animate-pulse rounded-md bg-surface-muted motion-reduce:animate-none",
  variants: {
    shape: {
      block: "",
      line: "h-4",
      circle: "rounded-full",
    },
  },
  defaultVariants: {
    shape: "block",
  },
});

export function Skeleton({ shape, className }: { shape?: "block" | "line" | "circle"; className?: string }) {
  return <div aria-hidden className={skeleton({ shape, class: className })} />;
}

/** Wraps a loading layout so screen readers hear "Loading" once instead of a pile of empty boxes. */
export function SkeletonRegion({ label = "Loading", children }: { label?: string; children: ReactNode }) {
  return (
    <div role="status" aria-live="polite" aria-busy="true">
      <span className="sr-only">{label}…</span>
      {children}
    </div>
  );
}
