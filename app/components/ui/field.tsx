import type { ComponentProps, ReactNode } from "react";

import { tv, type VariantProps } from "~/lib/tv";

export const label = tv({
  base: "text-sm font-medium text-text-primary",
  variants: {
    disabled: {
      true: "text-text-disabled",
    },
  },
});

export function Label({ className, disabled, ...props }: ComponentProps<"label"> & VariantProps<typeof label>) {
  return <label className={label({ disabled, class: className })} {...props} />;
}

export const input = tv({
  base: [
    "block w-full rounded-md border bg-surface px-3 text-sm text-text-primary placeholder:text-text-muted",
    "transition-[border-color,box-shadow] duration-150 motion-reduce:transition-none",
    "focus:ring-4 focus:outline-none",
    "disabled:bg-surface-muted disabled:text-text-disabled",
  ],
  variants: {
    size: {
      md: "h-10",
      lg: "h-12 text-base",
    },
    invalid: {
      true: "border-danger focus:border-danger focus:ring-danger/10",
      false: "border-border-strong focus:border-border-focus focus:ring-primary/10",
    },
    multiline: {
      true: "h-auto min-h-24 resize-y py-2.5 leading-relaxed",
    },
  },
  defaultVariants: {
    size: "md",
    invalid: false,
  },
});

type InputVariants = Omit<VariantProps<typeof input>, "multiline">;

export function Input({ size, invalid, className, ...props }: Omit<ComponentProps<"input">, "size"> & InputVariants) {
  return (
    <input aria-invalid={invalid || undefined} className={input({ size, invalid, class: className })} {...props} />
  );
}

export function Textarea({ invalid, className, ...props }: ComponentProps<"textarea"> & Pick<InputVariants, "invalid">) {
  return (
    <textarea
      aria-invalid={invalid || undefined}
      className={input({ invalid, multiline: true, class: className })}
      {...props}
    />
  );
}

/** Label + control + hint/error, stacked. */
export function Field({
  label: labelText,
  htmlFor,
  hint,
  error,
  optional,
  children,
  className,
}: {
  label: ReactNode;
  htmlFor: string;
  hint?: ReactNode;
  error?: ReactNode;
  optional?: boolean;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={`space-y-1.5 ${className ?? ""}`}>
      <Label htmlFor={htmlFor} className="flex items-baseline justify-between gap-2">
        {labelText}
        {optional && <span className="text-xs font-normal text-text-muted">Optional</span>}
      </Label>
      {children}
      {error ? (
        <p id={`${htmlFor}-error`} role="alert" className="text-xs text-danger-text">
          {error}
        </p>
      ) : hint ? (
        <p id={`${htmlFor}-hint`} className="text-xs text-text-muted">
          {hint}
        </p>
      ) : null}
    </div>
  );
}
