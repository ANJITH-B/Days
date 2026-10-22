import { focusRing, tv } from "~/lib/tv";

/** Pill used for filters and quick suggestions. Apply to a Link or button. */
export const chip = tv({
  base: [
    "inline-flex h-8 shrink-0 cursor-pointer items-center gap-1.5 rounded-full border px-3 text-sm font-medium",
    "transition-colors duration-150 motion-reduce:transition-none [&_svg]:size-3.5",
    focusRing,
  ],
  variants: {
    selected: {
      true: "border-primary bg-primary text-primary-foreground",
      false: "border-border bg-surface text-text-secondary hover:border-border-strong hover:text-text-primary",
    },
  },
  defaultVariants: {
    selected: false,
  },
});
