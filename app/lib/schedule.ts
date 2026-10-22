import { daysBetween, parseDateKey } from "./dates";
import type {
  Action,
  DateKey,
  ProgressionType,
  ProgressiveAction,
  RepetitiveConfig,
  TimeGap,
} from "./models";

/* Scheduling rules shared by the mock API and the UI's schedule previews. */

/** Whether a repetitive schedule that started on `start` falls on `date`. */
export function isRepetitiveDue(config: RepetitiveConfig, start: DateKey, date: DateKey): boolean {
  const diff = daysBetween(start, date);
  if (diff < 0) return false;

  const every = Math.max(1, config.interval_value);
  if (config.time_gap === "daily") return diff % every === 0;
  if (config.time_gap === "weekly") return diff % (7 * every) === 0;

  // Monthly: same day of month as the start, clamped to the month's last day.
  const s = parseDateKey(start);
  const d = parseDateKey(date);
  const monthDiff =
    (d.getUTCFullYear() - s.getUTCFullYear()) * 12 + (d.getUTCMonth() - s.getUTCMonth());
  const lastDay = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate();
  return monthDiff % every === 0 && d.getUTCDate() === Math.min(s.getUTCDate(), lastDay);
}

export function bySequence(a: ProgressiveAction, b: ProgressiveAction): number {
  return a.progressive_config.sequence_order - b.progressive_config.sequence_order;
}

const GAP_UNIT: Record<TimeGap, string> = { daily: "day", weekly: "week", monthly: "month" };

/** "Every day", "Every 2 weeks", … */
export function describeRepetitive({ time_gap, interval_value }: RepetitiveConfig): string {
  const unit = GAP_UNIT[time_gap];
  return interval_value === 1 ? `Every ${unit}` : `Every ${interval_value} ${unit}s`;
}

export const PROGRESSION_LABEL: Record<ProgressionType, string> = {
  each_action_per_day: "One step per day",
  on_after_another: "One after another",
};

export const PROGRESSION_HINT: Record<ProgressionType, string> = {
  each_action_per_day: "Each day brings the next step, whether or not you finished the last.",
  on_after_another: "The next step appears only after you complete the current one.",
};

/** Short schedule text for any action. */
export function describeSchedule(action: Action): string {
  return action.mode === "repetitive"
    ? describeRepetitive(action.repetitive_config)
    : PROGRESSION_LABEL[action.progressive_config.progression_type];
}

/** Position of a progressive action within its routine's sequence of the same type. */
export function stepOf(action: ProgressiveAction, all: Action[]) {
  const steps = all
    .filter(
      (a): a is ProgressiveAction =>
        a.mode === "progressive" &&
        a.routine_id === action.routine_id &&
        a.progressive_config.progression_type === action.progressive_config.progression_type,
    )
    .sort(bySequence);
  return { index: steps.findIndex((a) => a.action_id === action.action_id) + 1, total: steps.length };
}
