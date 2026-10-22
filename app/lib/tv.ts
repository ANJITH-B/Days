import { createTV } from "tailwind-variants";

export type { VariantProps } from "tailwind-variants";

/**
 * Project-wide `tv` — teaches tailwind-merge about custom theme keys from
 * app/app.css so overrides like `class="rounded-card"` replace `rounded-md`.
 */
export const tv = createTV({
  twMergeConfig: {
    extend: {
      theme: {
        radius: ["card"],
      },
    },
  },
});

/** Shared keyboard focus style for interactive elements. */
export const focusRing =
  "outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-border-focus";
