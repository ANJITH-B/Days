/** ISO 8601 timestamp, e.g. "2026-03-30T00:00:00Z". */
export type Timestamp = string;
/** Calendar date, e.g. "2026-03-30". */
export type DateKey = string;

/** Top-level grouping of actions under one topic, e.g. "Learning". */
export interface Routine {
  routine_id: string;
  name: string;
  description: string;
  category: string;
  is_paused: boolean;
  created_at: Timestamp;
  updated_at: Timestamp;
}

export type ActionMode = "repetitive" | "progressive";
export type ActionStatus = "active" | "paused" | "completed";
export type TimeGap = "daily" | "weekly" | "monthly";
export type ProgressionType = "on_after_another" | "each_action_per_day";

export interface RepetitiveConfig {
  time_gap: TimeGap;
  /** Every N days / weeks / months. */
  interval_value: number;
}

export interface ProgressiveConfig {
  /** Position within the routine's progressive sequence. */
  sequence_order: number;
  progression_type: ProgressionType;
}

interface ActionBase {
  action_id: string;
  routine_id: string;
  name: string;
  status: ActionStatus;
  created_at: Timestamp;
}

export interface RepetitiveAction extends ActionBase {
  mode: "repetitive";
  repetitive_config: RepetitiveConfig;
  progressive_config: null;
}

export interface ProgressiveAction extends ActionBase {
  mode: "progressive";
  repetitive_config: null;
  progressive_config: ProgressiveConfig;
}

export type Action = RepetitiveAction | ProgressiveAction;

export type InstanceStatus = "pending" | "completed" | "skipped" | "rescheduled";

/** One action's entry on a given day of the Daily Checklist. */
export interface DailyActionInstance {
  instance_id: string;
  action_id: string;
  routine_id: string;
  scheduled_date: DateKey;
  status: InstanceStatus;
  rescheduled_to: DateKey | null;
  completed_at: Timestamp | null;
}

export interface ApiError {
  error: { message: string };
}
