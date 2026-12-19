import { CalendarClock, CalendarDays, ChevronLeft, ChevronRight, ListOrdered, Repeat, StepForward } from "lucide-react";
import { useState, type ReactNode } from "react";

import { Button } from "~/components/ui/button";
import { ChoiceCards, SegmentedControl } from "~/components/ui/choice";
import { Field, Input } from "~/components/ui/field";
import { NumberStepper } from "~/components/ui/stepper";
import { Heading, Text } from "~/components/ui/typography";
import { addDays, daysBetween, formatDayOfMonth, formatShortDate, formatWeekday } from "~/lib/dates";
import type { DateKey, ProgressionType, ProgressiveAction, TimeGap } from "~/lib/models";
import { describeRepetitive, isRepetitiveDue, PROGRESSION_HINT, PROGRESSION_LABEL } from "~/lib/schedule";
import { tv } from "~/lib/tv";
import type { ActionDraft } from "./action-draft";

const UNIT: Record<TimeGap, [string, string]> = {
  daily: ["day", "days"],
  weekly: ["week", "weeks"],
  monthly: ["month", "months"],
};

export const editorSection = tv({
  slots: {
    root: "space-y-4",
    header: "space-y-1",
  },
});

export function EditorSection({ title, description, children }: { title: string; description?: string; children: ReactNode }) {
  const styles = editorSection();
  return (
    <section className={styles.root()}>
      <div className={styles.header()}>
        <Heading size="item" as="h2">
          {title}
        </Heading>
        {description && <Text>{description}</Text>}
      </div>
      {children}
    </section>
  );
}

/**
 * The action form body, shared by "new" (submit button) and "detail" (autosave).
 * Fully controlled: the parent owns the draft.
 */
export function ActionEditor({
  draft,
  onChange,
  siblings,
  today,
  nameError,
  autoFocus,
}: {
  draft: ActionDraft;
  onChange: (patch: Partial<ActionDraft>) => void;
  /** Other progressive actions in the routine (excluding this one). */
  siblings: ProgressiveAction[];
  today: DateKey;
  nameError?: string;
  autoFocus?: boolean;
}) {
  const sameType = siblings.filter((s) => s.progressive_config.progression_type === draft.progression_type);
  const maxPosition = sameType.length + 1;

  return (
    <div className="space-y-10">
      <Field label="Name" htmlFor="action-name" error={nameError}>
        <Input
          id="action-name"
          size="lg"
          required
          autoFocus={autoFocus}
          autoComplete="off"
          placeholder="e.g. Read 10 pages"
          value={draft.name}
          invalid={Boolean(nameError)}
          onChange={(e) => onChange({ name: e.target.value })}
        />
      </Field>

      <EditorSection title="Type" description="How should this action show up in your day?">
        <ChoiceCards
          name="mode"
          label="Action type"
          value={draft.mode}
          onChange={(mode) => onChange({ mode })}
          options={[
            {
              value: "repetitive",
              label: "Repeating",
              description: "Comes back on a schedule — every day, week or month.",
              icon: <Repeat />,
            },
            {
              value: "progressive",
              label: "Step in a sequence",
              description: "Part of an ordered series you work through.",
              icon: <ListOrdered />,
            },
          ]}
        />
      </EditorSection>

      {draft.mode === "repetitive" ? (
        <EditorSection title="Schedule">
          <SegmentedControl
            name="time_gap"
            label="Repeats"
            value={draft.time_gap}
            onChange={(time_gap) => onChange({ time_gap })}
            options={[
              { value: "daily", label: "Daily" },
              { value: "weekly", label: "Weekly" },
              { value: "monthly", label: "Monthly" },
            ]}
          />
          <div className="flex items-center gap-3">
            <Text tone="primary" weight="medium" as="span">
              Every
            </Text>
            <NumberStepper
              label="interval"
              min={1}
              max={30}
              value={draft.interval_value}
              onChange={(interval_value) => onChange({ interval_value })}
            />
            <Text tone="primary" weight="medium" as="span">
              {UNIT[draft.time_gap][draft.interval_value === 1 ? 0 : 1]}
            </Text>
          </div>
          <SchedulePreview draft={draft} today={today} onPick={(start_date) => onChange({ start_date })} />
        </EditorSection>
      ) : (
        <EditorSection title="Sequence">
          <ChoiceCards
            name="progression_type"
            label="Progression"
            columns={1}
            value={draft.progression_type}
            onChange={(progression_type) =>
              onChange({
                progression_type,
                sequence_order: Math.min(draft.sequence_order, siblingsOfType(siblings, progression_type).length + 1),
              })
            }
            options={(["on_after_another", "each_action_per_day"] as const).map((type) => ({
              value: type,
              label: PROGRESSION_LABEL[type],
              description: PROGRESSION_HINT[type],
              icon: type === "on_after_another" ? <StepForward /> : <CalendarDays />,
            }))}
          />
          <div className="flex items-center gap-3">
            <Text tone="primary" weight="medium" as="span">
              Step
            </Text>
            <NumberStepper
              label="position"
              min={1}
              max={maxPosition}
              value={Math.min(draft.sequence_order, maxPosition)}
              onChange={(sequence_order) => onChange({ sequence_order })}
            />
            <Text tone="primary" weight="medium" as="span">
              of {maxPosition}
            </Text>
          </div>
          <SequencePreview name={draft.name} position={Math.min(draft.sequence_order, maxPosition)} steps={sameType} />
        </EditorSection>
      )}
    </div>
  );
}

const siblingsOfType = (siblings: ProgressiveAction[], type: ProgressionType) =>
  siblings.filter((s) => s.progressive_config.progression_type === type);

export const preview = tv({
  slots: {
    root: "space-y-4 rounded-card bg-surface-secondary p-4",
    summary: "flex items-start gap-3",
    summaryIcon: "grid size-9 shrink-0 place-items-center rounded-md bg-surface text-text-secondary shadow-card [&_svg]:size-4",
    nav: "flex items-center justify-between gap-2",
    navButton: "size-8 [&_svg]:size-4",
    range: "text-center",
    grid: "grid grid-cols-7 gap-1",
    day: [
      "group flex cursor-pointer flex-col items-center gap-1 rounded-md py-1",
      "focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-border-focus",
    ],
    weekday: "text-xs font-medium text-text-muted",
    number: [
      "grid size-8 place-items-center rounded-full text-xs font-medium tabular-nums",
      "transition-colors duration-150 motion-reduce:transition-none",
    ],
    hint: "text-center",
  },
  variants: {
    due: {
      true: { number: "bg-accent text-text-inverse group-hover:bg-accent-hover" },
      false: { number: "text-text-muted group-hover:bg-surface-active group-hover:text-text-primary" },
    },
    isToday: {
      true: { number: "ring-2 ring-border-strong ring-offset-2 ring-offset-surface-secondary" },
    },
  },
});

/** Days per page of the preview: half a month. */
const PAGE_DAYS = 14;
/** How far ahead the preview pages: about a year. */
const MAX_PAGE = 26;

/**
 * Two weeks at a time, from today, with the days this schedule lands on
 * highlighted; arrows page through later half-months. Picking a day makes it
 * the next one: the schedule then counts from there.
 */
function SchedulePreview({
  draft,
  today,
  onPick,
}: {
  draft: ActionDraft;
  today: DateKey;
  onPick: (day: DateKey) => void;
}) {
  const config = { time_gap: draft.time_gap, interval_value: draft.interval_value };
  const isDue = (date: DateKey) => isRepetitiveDue(config, draft.start_date, date);
  const next = Array.from({ length: 400 }, (_, i) => addDays(today, i)).find(isDue);
  // Open on the half-month holding the next day, so a far-off pick is visible.
  const [page, setPage] = useState(() =>
    next ? Math.min(MAX_PAGE, Math.floor(daysBetween(today, next) / PAGE_DAYS)) : 0,
  );
  const first = addDays(today, page * PAGE_DAYS);
  const days = Array.from({ length: PAGE_DAYS }, (_, i) => addDays(first, i));
  const range = `${formatShortDate(days[0])} – ${formatShortDate(days[PAGE_DAYS - 1])}`;
  const styles = preview();

  return (
    <div className={styles.root()}>
      <div className={styles.summary()}>
        <span aria-hidden className={styles.summaryIcon()}>
          <CalendarClock />
        </span>
        <div>
          <Text tone="primary" weight="medium">
            {describeRepetitive(config)}
          </Text>
          <Text size="xs" tone="muted">
            {next ? (next === today ? "Next: today" : `Next: ${formatWeekday(next)}, ${formatShortDate(next)}`) : "Not scheduled"}
          </Text>
        </div>
      </div>
      <div className={styles.nav()}>
        <Button
          intent="ghost"
          size="icon"
          className={styles.navButton()}
          aria-label="Previous two weeks"
          disabled={page === 0}
          onClick={() => setPage((p) => Math.max(0, p - 1))}
        >
          <ChevronLeft />
        </Button>
        <Text size="xs" tone="secondary" weight="medium" className={styles.range()} aria-live="polite">
          {page === 0 ? `Next two weeks · ${range}` : range}
        </Text>
        <Button
          intent="ghost"
          size="icon"
          className={styles.navButton()}
          aria-label="Following two weeks"
          disabled={page === MAX_PAGE}
          onClick={() => setPage((p) => Math.min(MAX_PAGE, p + 1))}
        >
          <ChevronRight />
        </Button>
      </div>
      <div className={styles.grid()} role="group" aria-label={`Choose the next day, ${range}`}>
        {days.map((day) => {
          const due = isDue(day);
          const s = preview({ due, isToday: day === today });
          return (
            <button
              key={day}
              type="button"
              className={s.day()}
              aria-pressed={day === next}
              aria-label={`${formatWeekday(day)}, ${formatShortDate(day)}${due ? ", scheduled" : ""}`}
              onClick={() => onPick(day)}
            >
              <span aria-hidden className={s.weekday()}>
                {formatWeekday(day).charAt(0)}
              </span>
              <span aria-hidden className={s.number()}>
                {formatDayOfMonth(day)}
              </span>
            </button>
          );
        })}
      </div>
      <Text size="xs" tone="muted" className={styles.hint()}>
        Tap a day to make it the next one.
      </Text>
    </div>
  );
}

export const sequencePreview = tv({
  slots: {
    root: "space-y-1 rounded-card bg-surface-secondary p-2",
    row: "flex items-center gap-3 rounded-md px-2 py-2 text-sm",
    marker: "grid size-6 shrink-0 place-items-center rounded-full text-xs font-semibold tabular-nums",
  },
  variants: {
    self: {
      true: { row: "bg-surface font-medium text-text-primary shadow-card", marker: "bg-primary text-primary-foreground" },
      false: { row: "text-text-secondary", marker: "border border-border-strong bg-surface text-text-muted" },
    },
  },
});

/** The sequence with this action placed at its chosen position. */
function SequencePreview({ name, position, steps }: { name: string; position: number; steps: ProgressiveAction[] }) {
  const rows = steps.map((s) => ({ key: s.action_id, name: s.name, self: false }));
  rows.splice(position - 1, 0, { key: "self", name: name || "This action", self: true });

  return (
    <ol className={sequencePreview().root()} aria-label="Sequence preview">
      {rows.map((row, i) => {
        const styles = sequencePreview({ self: row.self });
        return (
          <li key={row.key} className={styles.row()} aria-current={row.self ? "step" : undefined}>
            <span aria-hidden className={styles.marker()}>
              {i + 1}
            </span>
            <span className="truncate">{row.name}</span>
          </li>
        );
      })}
    </ol>
  );
}
