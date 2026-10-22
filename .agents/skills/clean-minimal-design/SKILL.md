---
name: clean-minimal-design
description: Design and build clean, minimal UI using this project's Tailwind CSS v4 design tokens (app/app.css). Use when creating or restyling pages, components, layouts, forms, lists, tags, badges, dialogs, or empty states, when adding or changing design tokens, or when asked to make a UI "cleaner", "simpler", "minimal", "less cluttered", or "more polished".
license: MIT
---

# Clean Minimal Design

Minimal design is not "less styling" — it is fewer decisions, each made deliberately. Every element, color, border, and shadow must earn its place. When in doubt, remove it.

All styling uses the semantic tokens defined in `app/app.css`. **Never use raw Tailwind palette colors** (`gray-500`, `blue-600`, `#fff`) or arbitrary values in components.

## Workflow

1. **Name the one job of the screen.** Anything that doesn't serve it is demoted or removed.
2. **Build hierarchy with type and space first.** Reach for color, borders, or shadows only when size, weight, and spacing can't do the job.
3. **Style with tokens only** (tables below).
4. **Subtract pass.** Before finishing, remove at least one thing: a divider, a redundant label, a decorative icon, an extra color.
5. **Check phone width, keyboard focus, and contrast.**

## Principles

- **Neutral by default.** The UI is built from `primary` (dark slate), surfaces, text grays, and borders. Color is the exception.
- **Accent (green) means "selected" or "positive"** — the current tab, a checked item, a selected border. It is not decoration.
- **One primary action per view.** `bg-primary` buttons are rare; secondary actions are surface/ghost buttons.
- **Whitespace is the separator.** Prefer spacing over borders; prefer one subtle border over a shadow; never stack border + shadow + tinted background on one element.
- **Status and tag colors carry meaning only.** Never use `danger`, `info`, or `tag-*` colors for visual variety.
- **Consistency beats novelty.** Same radius, spacing steps, and button styles everywhere.

## Token Reference

### How tokens are wired

`app/app.css` has two layers:

1. **`:root`** — raw values (`--color-primary: #303942`). This is the only place hex values live.
2. **`@theme inline`** — exposes tokens as Tailwind utilities (`bg-primary`, `text-text-secondary`, `rounded-card`).

Rules for editing tokens:

- Add the raw value to `:root`, then map it in `@theme inline`. A token not mapped in `@theme` has no utility.
- Keep `:root` **unlayered** (not inside `@layer`). Some aliases share their raw token's name (`--color-primary: var(--color-primary)`); this only resolves because unlayered `:root` beats Tailwind's `@layer theme`.
- For dark mode or theming, override the raw `:root` values (e.g. under `[data-theme="dark"]`); never change the `@theme` mapping.

### Color utilities

| Purpose | Utility |
|---|---|
| Primary button / strong emphasis | `bg-primary` `hover:bg-primary-hover` `active:bg-primary-active` `text-primary-foreground` |
| Selected / positive accent | `bg-accent` `hover:bg-accent-hover` `text-accent` |
| Page background | `bg-background` |
| App canvas (behind panels) | `bg-app` |
| Card / panel | `bg-surface` |
| Subtle section, sidebar | `bg-surface-secondary` |
| Row hover / pressed | `hover:bg-surface-hover` `active:bg-surface-active` |
| Muted fill (inputs, chips) | `bg-surface-muted` |
| Modal backdrop | `bg-overlay` |
| Body text | `text-text-primary` |
| Supporting text | `text-text-secondary` |
| Meta, timestamps, placeholders | `text-text-muted` `placeholder:text-text-muted` |
| Disabled text | `text-text-disabled` |
| Text on dark fills | `text-text-inverse` |
| Links | `text-text-link` |
| Default border / divider | `border-border` `divide-border` |
| Input borders, emphasis | `border-border-strong` |
| Hairline inside cards | `border-border-subtle` |
| Focus ring | `focus-visible:outline-border-focus` |
| Selected item outline | `border-border-selected` |
| Drop zones, placeholders | `border-dashed border-border-dashed` |

### Status

Each status has three tokens: solid (`success`), background (`success-bg`), and readable text (`success-text`). Use `-bg` + `-text` together for badges and alerts; the solid color is for dots, icons, and progress bars only — not for text.

`success` · `warning` · `danger` · `info` · `neutral`

### Tags

User-assigned categories only: `bg-tag-{blue|red|green|yellow}-bg text-tag-{…}-text`.

### Radius, shadow, type, spacing

- **Radius:** `rounded-sm` (chips, small controls), `rounded-md` (buttons, inputs), `rounded-card` (cards, panels, dialogs), `rounded-full` (avatars, pills, dots).
- **Shadow:** none by default. `shadow-card` for cards sitting on `bg-app`; `shadow-popover` for menus, popovers, dialogs. Never both a shadow and a strong border.
- **Typography:** one family (`font-sans`, Inter). At most 4 sizes per screen: `text-xs`/`text-sm` (meta), `text-sm`/`text-base` (body), `text-lg` (section), `text-2xl` (page title). Weights: `font-normal`, `font-medium` (labels, buttons), `font-semibold` (headings). Headings get `tracking-tight`. Paragraphs `max-w-prose leading-relaxed`.
- **Spacing:** 4px scale, steps `1 2 3 4 6 8 12 16`. Components `gap-2`–`gap-4`, `p-4`–`p-6`; sections `space-y-8`–`space-y-12`; page gutters `px-4 sm:px-6`.
- **Motion:** `transition-colors duration-150` on interactive elements only; add `motion-reduce:transition-none`. No entrance animations.

## Component Patterns

### Buttons

```tsx
// Primary — one per view
<button className="inline-flex h-10 items-center gap-2 rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary-hover active:bg-primary-active focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-border-focus disabled:bg-surface-muted disabled:text-text-disabled">
  Save
</button>

// Secondary
<button className="inline-flex h-10 items-center gap-2 rounded-md border border-border bg-surface px-4 text-sm font-medium text-text-primary transition-colors hover:bg-surface-hover active:bg-surface-active">
  Cancel
</button>

// Ghost
<button className="inline-flex h-10 items-center gap-2 rounded-md px-3 text-sm font-medium text-text-secondary transition-colors hover:bg-surface-hover hover:text-text-primary">
  More
</button>
```

### Input

```tsx
<label className="block space-y-1.5">
  <span className="text-sm font-medium text-text-primary">Email</span>
  <input
    type="email"
    className="block h-10 w-full rounded-md border border-border-strong bg-surface px-3 text-sm text-text-primary placeholder:text-text-muted focus:border-border-focus focus:outline-none"
  />
  <span className="text-xs text-text-muted">We'll never share it.</span>
</label>
```

Always a visible label — placeholders are hints, not labels. Error state: `border-danger` plus a `text-danger-text text-xs` message.

### Card on the app canvas

```tsx
<div className="bg-app min-h-dvh p-4 sm:p-6">
  <section className="rounded-card bg-surface p-6 shadow-card">
    <h2 className="text-lg font-semibold tracking-tight">Today</h2>
    <p className="mt-1 text-sm text-text-secondary">3 tasks remaining</p>
  </section>
</div>
```

On `bg-background` pages, drop the shadow and use `border border-border` instead — or no container at all.

### List (prefer over card grids)

```tsx
<ul className="divide-y divide-border-subtle">
  <li className="flex items-center justify-between px-4 py-3 transition-colors hover:bg-surface-hover">
    <span className="text-sm text-text-primary">Item</span>
    <span className="text-xs text-text-muted">2h ago</span>
  </li>
</ul>
```

Selected row: `bg-surface-active` with a `border-l-2 border-border-selected` marker — not a full colored background.

### Badge and tag

```tsx
<span className="inline-flex items-center gap-1.5 rounded-full bg-success-bg px-2 py-0.5 text-xs font-medium text-success-text">
  <span className="size-1.5 rounded-full bg-success" />
  Done
</span>

<span className="rounded-sm bg-tag-blue-bg px-2 py-0.5 text-xs font-medium text-tag-blue-text">Work</span>
```

### Dialog

```tsx
<div className="fixed inset-0 grid place-items-center bg-overlay p-4">
  <div role="dialog" aria-modal="true" className="w-full max-w-md rounded-card bg-surface p-6 shadow-popover">
    <h2 className="text-lg font-semibold tracking-tight">Delete entry?</h2>
    <p className="mt-2 text-sm text-text-secondary">This can't be undone.</p>
    <div className="mt-6 flex justify-end gap-2">{/* ghost Cancel, then primary/danger action */}</div>
  </div>
</div>
```

Destructive confirm button is the one place a solid status fill is allowed: `bg-danger text-text-inverse hover:opacity-90`.

### Empty state

One line, one action, no illustration.

```tsx
<div className="rounded-card border border-dashed border-border-dashed py-12 text-center">
  <p className="text-sm text-text-muted">No entries yet.</p>
  {/* one primary or secondary button */}
</div>
```

## Anti-patterns

Remove on sight:

- Raw palette classes (`text-gray-500`, `bg-blue-50`) or hex/arbitrary values in components
- Accent green used for anything other than selection or positive state
- Status/tag colors used decoratively, or solid status colors (`text-danger`) used for body text — use `-text` variants
- Border + shadow + tinted background on the same element
- Nested cards
- More than one `bg-primary` button in view
- Icons next to every label or menu item; emoji as decoration
- Centered body text longer than two lines
- `text-text-muted` or `text-text-disabled` for content people need to read

## Accessibility

Minimal must not mean low-contrast or invisible affordances.

- Readable content uses `text-text-primary` or `text-text-secondary`. `text-text-muted` (#8b9299) is below 4.5:1 on white — use it only for non-essential meta at `text-xs`/`text-sm`.
- `text-accent` on white is low contrast — use the accent as a fill, border, or icon, not for text.
- Every interactive element has a visible `focus-visible` style using `border-focus`.
- Touch targets ≥ 40px (`h-10`).
- Links in running text are underlined (`underline underline-offset-4`), not color-only.

## Final Checklist

- [ ] The screen's one job is obvious within 3 seconds
- [ ] Only token utilities used — no raw palette colors or arbitrary values
- [ ] One primary action; accent used only for selection/positive state
- [ ] ≤ 4 type sizes; sections separated by space, not lines
- [ ] Works at 375px width with no horizontal scroll
- [ ] Focus states visible; readable text passes contrast
- [ ] Did a subtract pass and removed something
