import type { ComponentProps } from "react";
import { Link } from "react-router";

import { focusRing, tv, type VariantProps } from "~/lib/tv";
import { prefetchHandlers } from "~/lib/queries";

export const button = tv({
  base: [
    "inline-flex shrink-0 cursor-pointer items-center justify-center gap-2 rounded-md text-sm font-medium whitespace-nowrap select-none",
    "transition-colors duration-150 motion-reduce:transition-none",
    "disabled:pointer-events-none disabled:opacity-50 [&_svg]:size-4 [&_svg]:shrink-0",
    focusRing,
  ],
  variants: {
    intent: {
      primary: "bg-primary text-primary-foreground hover:bg-primary-hover active:bg-primary-active",
      secondary:
        "border border-border bg-surface text-text-primary hover:bg-surface-hover active:bg-surface-active",
      ghost:
        "text-text-secondary hover:bg-surface-hover hover:text-text-primary active:bg-surface-active",
      danger: "bg-danger text-text-inverse hover:opacity-90 active:opacity-100",
      "danger-ghost": "text-danger-text hover:bg-danger-bg",
    },
    size: {
      sm: "h-8 px-3 text-xs",
      md: "h-10 px-4",
      lg: "h-12 px-5 text-base",
      icon: "size-10 [&_svg]:size-5",
    },
    block: {
      true: "w-full",
    },
  },
  defaultVariants: {
    intent: "secondary",
    size: "md",
  },
});

type ButtonVariants = VariantProps<typeof button>;

export function Button({
  intent,
  size,
  block,
  className,
  type = "button",
  ...props
}: ComponentProps<"button"> & ButtonVariants) {
  return <button type={type} className={button({ intent, size, block, class: className })} {...props} />;
}

/** Starts loading the target screen's code and data on hover, focus or touch. */
export function ButtonLink({
  intent,
  size,
  block,
  className,
  prefetch = "intent",
  ...props
}: ComponentProps<typeof Link> & ButtonVariants) {
  return (
    <Link
      className={button({ intent, size, block, class: className })}
      prefetch={prefetch}
      {...prefetchHandlers(props.to)}
      {...props}
    />
  );
}
