import { CalendarClock, CalendarDays, ListOrdered, Repeat, StepForward } from "lucide-react";
import type { ReactNode } from "react";

import { ChoiceCards, SegmentedControl } from "~/components/ui/choice";
import { Field, Input } from "~/components/ui/field";
import { NumberStepper } from "~/components/ui/stepper";
import { Heading, Text } from "~/components/ui/typography";
import { addDays, formatDayOfMonth, formatShortDate, formatWeekday } from "~/lib/dates";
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
  startDate,
  today,
  nameError,
  autoFocus,
}: {
  draft: ActionDraft;
  onChange: (patch: Partial<ActionDraft>) => void;
  /** Other progressive actions in the routine (excluding this one). */
  siblings: ProgressiveAction[];
  /** When the schedule counts from: today for a new action, created_at for an existing one. */
  startDate: DateKey;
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
          <SchedulePreview draft={draft} startDate={startDate} today={today} />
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
    grid: "grid grid-cols-7 gap-1",
    day: "flex flex-col items-center gap-1 py-1",
    weekday: "text-xs font-medium text-text-muted",
    number: "grid size-8 place-items-center rounded-full text-xs font-medium tabular-nums",
  },
  variants: {
    due: {
      true: { number: "bg-accent text-text-inverse" },
      false: { number: "text-text-muted" },
    },
    isToday: {
      true: { number: "ring-2 ring-border-strong ring-offset-2 ring-offset-surface-secondary" },
    },
  },
});

/** Two weeks from today with the days this schedule lands on highlighted. */
function SchedulePreview({ draft, startDate, today }: { draft: ActionDraft; startDate: DateKey; today: DateKey }) {
  const config = { time_gap: draft.time_gap, interval_value: draft.interval_value };
  const isDue = (date: DateKey) => isRepetitiveDue(config, startDate, date);
  const days = Array.from({ length: 14 }, (_, i) => addDays(today, i));
  const next = Array.from({ length: 400 }, (_, i) => addDays(today, i)).find(isDue);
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
      <div className={styles.grid()} aria-label="Next two weeks" role="img">
        {days.map((day) => {
          const s = preview({ due: isDue(day), isToday: day === today });
          return (
            <div key={day} className={s.day()}>
              <span className={s.weekday()}>{formatWeekday(day).charAt(0)}</span>
              <span className={s.number()}>{formatDayOfMonth(day)}</span>
            </div>
          );
        })}
      </div>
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
