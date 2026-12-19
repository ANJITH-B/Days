import { useEffect, useRef, useState, type KeyboardEvent } from "react";

import { tv, type VariantProps } from "~/lib/tv";

export const inlineEdit = tv({
  base: [
    "block w-full rounded-md border border-transparent bg-transparent px-2 -mx-2 text-text-primary placeholder:text-text-muted",
    "transition-colors duration-150 motion-reduce:transition-none",
    "hover:bg-surface-hover focus:border-border-focus focus:bg-surface focus:ring-4 focus:ring-primary/10 focus:outline-none",
  ],
  variants: {
    variant: {
      title: "py-1 text-2xl leading-tight font-semibold tracking-tight md:text-3xl",
      body: "field-sizing-content min-h-10 resize-none py-1.5 text-base leading-relaxed text-text-secondary focus:text-text-primary",
      field: "h-9 py-1 text-sm",
    },
  },
  defaultVariants: {
    variant: "field",
  },
});

/**
 * Text that looks like plain content and edits in place. Saves on blur or
 * Enter when the value changed; Esc reverts.
 */
export function InlineEdit({
  value,
  onSave,
  label,
  variant,
  multiline = false,
  required = false,
  placeholder,
  list,
  id,
}: {
  value: string;
  onSave: (value: string) => void;
  label: string;
  multiline?: boolean;
  required?: boolean;
  placeholder?: string;
  list?: string;
  id?: string;
} & VariantProps<typeof inlineEdit>) {
  const [draft, setDraft] = useState(value);
  const focused = useRef(false);

  // Follow server updates unless the person is mid-edit.
  useEffect(() => {
    if (!focused.current) setDraft(value);
  }, [value]);

  const commit = () => {
    focused.current = false;
    const next = draft.trim();
    if (required && !next) return setDraft(value);
    if (next !== value) onSave(next);
    setDraft(next);
  };

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement | HTMLTextAreaElement>) => {
    if (event.key === "Escape") {
      setDraft(value);
      focused.current = false;
      requestAnimationFrame(() => (event.target as HTMLElement).blur());
    }
    if (event.key === "Enter" && (!multiline || event.metaKey || event.ctrlKey)) {
      event.preventDefault();
      (event.target as HTMLElement).blur();
    }
  };

  const shared = {
    id,
    "aria-label": label,
    value: draft,
    placeholder,
    className: inlineEdit({ variant }),
    onChange: (e: { target: { value: string } }) => setDraft(e.target.value),
    onFocus: () => (focused.current = true),
    onBlur: commit,
    onKeyDown,
  };

  return multiline ? <textarea rows={1} {...shared} /> : <input autoComplete="off" list={list} {...shared} />;
}
