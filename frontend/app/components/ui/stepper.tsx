import { Minus, Plus } from "lucide-react";

import { focusRing, tv } from "~/lib/tv";

export const stepper = tv({
  slots: {
    root: "inline-flex h-10 items-center rounded-md border border-border-strong bg-surface",
    button: [
      "grid size-10 cursor-pointer place-items-center text-text-secondary transition-colors hover:text-text-primary",
      "disabled:cursor-not-allowed disabled:text-text-disabled [&_svg]:size-4",
      focusRing,
    ],
    value: "w-10 text-center text-sm font-medium text-text-primary tabular-nums",
  },
});

export function NumberStepper({
  value,
  onChange,
  min = 1,
  max = 99,
  label,
  id,
}: {
  value: number;
  onChange: (value: number) => void;
  min?: number;
  max?: number;
  label: string;
  id?: string;
}) {
  const styles = stepper();
  return (
    <div className={styles.root()}>
      <button
        type="button"
        aria-label={`Decrease ${label}`}
        disabled={value <= min}
        onClick={() => onChange(Math.max(min, value - 1))}
        className={styles.button()}
      >
        <Minus />
      </button>
      <output id={id} aria-label={label} aria-live="polite" className={styles.value()}>
        {value}
      </output>
      <button
        type="button"
        aria-label={`Increase ${label}`}
        disabled={value >= max}
        onClick={() => onChange(Math.min(max, value + 1))}
        className={styles.button()}
      >
        <Plus />
      </button>
    </div>
  );
}
