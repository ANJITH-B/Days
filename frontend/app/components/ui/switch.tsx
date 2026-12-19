import type { ComponentProps } from "react";

import { focusRing, tv } from "~/lib/tv";

export const switchStyles = tv({
  slots: {
    track: [
      "relative inline-flex h-6 w-10 shrink-0 cursor-pointer items-center rounded-full p-0.5",
      "transition-colors duration-150 motion-reduce:transition-none disabled:cursor-not-allowed disabled:opacity-50",
      focusRing,
    ],
    thumb: "size-5 rounded-full bg-surface shadow-card transition-transform duration-150 motion-reduce:transition-none",
  },
  variants: {
    checked: {
      true: { track: "bg-accent", thumb: "translate-x-4" },
      false: { track: "bg-border-strong", thumb: "translate-x-0" },
    },
  },
});

export function Switch({
  checked,
  onCheckedChange,
  className,
  ...props
}: Omit<ComponentProps<"button">, "onChange"> & {
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
}) {
  const styles = switchStyles({ checked });
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => onCheckedChange(!checked)}
      className={styles.track({ class: className })}
      {...props}
    >
      <span aria-hidden className={styles.thumb()} />
    </button>
  );
}
