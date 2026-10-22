import type { ReactNode } from "react";

import { tv } from "~/lib/tv";

export interface ChoiceOption<T extends string> {
  value: T;
  label: string;
  description?: string;
  icon?: ReactNode;
}

interface ChoiceGroupProps<T extends string> {
  name: string;
  value: T;
  options: ChoiceOption<T>[];
  onChange: (value: T) => void;
  label: string;
  className?: string;
}

/* Both groups are native radio inputs, so keyboard and form submission work for free. */

export const segmented = tv({
  slots: {
    root: "flex w-full gap-1 rounded-md bg-surface-muted p-1",
    item: "flex-1",
    input: "peer sr-only",
    option: [
      "flex h-9 cursor-pointer items-center justify-center gap-1.5 rounded-sm px-3 text-sm font-medium text-text-secondary",
      "transition-colors duration-150 motion-reduce:transition-none hover:text-text-primary [&_svg]:size-4",
      "peer-checked:bg-surface peer-checked:text-text-primary peer-checked:shadow-card",
      "peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-border-focus",
    ],
  },
});

export function SegmentedControl<T extends string>({ name, value, options, onChange, label, className }: ChoiceGroupProps<T>) {
  const styles = segmented();
  return (
    <div role="radiogroup" aria-label={label} className={styles.root({ class: className })}>
      {options.map((option) => (
        <label key={option.value} className={styles.item()}>
          <input
            type="radio"
            name={name}
            value={option.value}
            checked={value === option.value}
            onChange={() => onChange(option.value)}
            className={styles.input()}
          />
          <span className={styles.option()}>
            {option.icon}
            {option.label}
          </span>
        </label>
      ))}
    </div>
  );
}

export const choiceCards = tv({
  slots: {
    root: "grid gap-3",
    card: [
      "group relative flex cursor-pointer items-start gap-3 rounded-card border border-border bg-surface p-4",
      "transition-colors duration-150 motion-reduce:transition-none hover:border-border-strong",
      "has-checked:border-border-selected has-checked:bg-surface-secondary",
      "has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-border-focus",
    ],
    input: "sr-only",
    icon: [
      "grid size-10 shrink-0 place-items-center rounded-md bg-surface-muted text-text-secondary [&_svg]:size-5",
      "transition-colors group-has-checked:bg-success-bg group-has-checked:text-success-text",
    ],
    body: "min-w-0 flex-1 space-y-0.5",
    title: "text-sm font-medium text-text-primary",
    description: "text-xs leading-relaxed text-text-secondary",
    radio: [
      "mt-0.5 grid size-5 shrink-0 place-items-center rounded-full border-2 border-border-strong",
      "group-has-checked:border-accent after:size-2 after:rounded-full after:bg-accent after:opacity-0 group-has-checked:after:opacity-100",
    ],
  },
  variants: {
    columns: {
      1: { root: "grid-cols-1" },
      2: { root: "grid-cols-1 sm:grid-cols-2" },
    },
  },
  defaultVariants: {
    columns: 2,
  },
});

export function ChoiceCards<T extends string>({
  name,
  value,
  options,
  onChange,
  label,
  className,
  columns,
}: ChoiceGroupProps<T> & { columns?: 1 | 2 }) {
  const styles = choiceCards({ columns });
  return (
    <div role="radiogroup" aria-label={label} className={styles.root({ class: className })}>
      {options.map((option) => (
        <label key={option.value} className={styles.card()}>
          <input
            type="radio"
            name={name}
            value={option.value}
            checked={value === option.value}
            onChange={() => onChange(option.value)}
            className={styles.input()}
          />
          {option.icon && <span className={styles.icon()}>{option.icon}</span>}
          <span className={styles.body()}>
            <span className={styles.title()}>{option.label}</span>
            {option.description && <span className={`block ${styles.description()}`}>{option.description}</span>}
          </span>
          <span aria-hidden className={styles.radio()} />
        </label>
      ))}
    </div>
  );
}
