/** ISO 8601 timestamp, e.g. "2026-03-30T00:00:00Z". */
export type Timestamp = string;
/** Calendar date, e.g. "2026-03-30". */
export type DateKey = string;

/** The signed-in person, taken from their Supabase session (filled from their Google profile). */
export interface AuthUser {
  /** Supabase auth user id (`auth.users.id`). */
  id: string;
  email: string;
  name: string;
  avatar_url: string | null;
}

/** Per-user settings, kept by the API. Dates are worked out in `timezone`. */
export interface Profile {
  user_id: string;
  user_name: string;
  /** IANA timezone name, e.g. "Asia/Kolkata". */
  timezone: string;
  /** 0 = Sunday … 6 = Saturday. */
  week_starts_on: number;
  /** The current date in `timezone`. */
  today: DateKey;
}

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
  /** The day the schedule counts from; for a repeating action, the first day it's due. */
  start_date: DateKey;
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

/** One action of a template: an action without ids, status or dates. */
export type TemplateAction =
  | Pick<RepetitiveAction, "name" | "mode" | "repetitive_config" | "progressive_config">
  | Pick<ProgressiveAction, "name" | "mode" | "repetitive_config" | "progressive_config">;

/** An example routine. Adding it gives the user their own copy to edit. */
export interface RoutineTemplate {
  template_id: string;
  name: string;
  description: string;
  category: string;
  actions: TemplateAction[];
}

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
