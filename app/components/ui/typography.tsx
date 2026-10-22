import type { ComponentProps, ElementType } from "react";

import { tv, type VariantProps } from "~/lib/tv";

export const heading = tv({
  base: "text-text-primary",
  variants: {
    size: {
      page: "text-3xl leading-tight font-semibold tracking-tight md:text-3xl",
      section: "text-medium leading-snug font-semibold tracking-tight",
      item: "text-base leading-snug font-medium",
      eyebrow: "text-xs font-medium tracking-wide text-text-muted uppercase",
    },
  },
  defaultVariants: {
    size: "section",
  },
});

const defaultHeadingTag = { page: "h1", section: "h2", item: "h3", eyebrow: "p" } as const;

export function Heading({
  size = "section",
  as,
  className,
  ...props
}: ComponentProps<"h2"> & VariantProps<typeof heading> & { as?: ElementType }) {
  const Tag = as ?? defaultHeadingTag[size];
  return <Tag className={heading({ size, class: className })} {...props} />;
}

export const text = tv({
  variants: {
    size: {
      xs: "text-xs",
      sm: "text-sm",
      base: "text-base leading-relaxed",
    },
    tone: {
      primary: "text-text-primary",
      secondary: "text-text-secondary",
      muted: "text-text-muted",
      danger: "text-danger-text",
      success: "text-success-text",
    },
    weight: {
      normal: "font-normal",
      medium: "font-medium",
    },
  },
  defaultVariants: {
    size: "sm",
    tone: "secondary",
    weight: "normal",
  },
});

export function Text({
  size,
  tone,
  weight,
  as: Tag = "p",
  className,
  ...props
}: ComponentProps<"p"> & VariantProps<typeof text> & { as?: ElementType }) {
  return <Tag className={text({ size, tone, weight, class: className })} {...props} />;
}
