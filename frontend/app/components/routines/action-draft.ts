import type { Action, ActionMode, ActionStatus, DateKey, ProgressionType, TimeGap } from "~/lib/models";

/** Flat, form-friendly shape of an action being created or edited. */
export interface ActionDraft {
  name: string;
  mode: ActionMode;
  status: ActionStatus;
  time_gap: TimeGap;
  interval_value: number;
  progression_type: ProgressionType;
  sequence_order: number;
  /** The day the schedule counts from; for a repeating action, the next day it's due. */
  start_date: DateKey;
}

export function emptyDraft(today: DateKey): ActionDraft {
  return {
    name: "",
    mode: "repetitive",
    status: "active",
    time_gap: "daily",
    interval_value: 1,
    progression_type: "on_after_another",
    sequence_order: 1,
    start_date: today,
  };
}

export function draftFromAction(action: Action): ActionDraft {
  return {
    ...emptyDraft(action.start_date),
    name: action.name,
    mode: action.mode,
    status: action.status,
    start_date: action.start_date,
    ...(action.mode === "repetitive" ? action.repetitive_config : action.progressive_config),
  };
}

export function draftToForm(draft: ActionDraft): Record<string, string> {
  return Object.fromEntries(Object.entries(draft).map(([key, value]) => [key, String(value)]));
}

/** Builds the API body from submitted form data; only the chosen mode's config is sent. */
export function actionBodyFromForm(form: FormData): Record<string, unknown> {
  const mode = String(form.get("mode"));
  return {
    name: String(form.get("name") ?? ""),
    mode,
    status: String(form.get("status") ?? "active"),
    ...(form.get("start_date") ? { start_date: String(form.get("start_date")) } : {}),
    ...(mode === "repetitive"
      ? {
          repetitive_config: {
            time_gap: String(form.get("time_gap")),
            interval_value: Number(form.get("interval_value")),
          },
        }
      : {
          progressive_config: {
            progression_type: String(form.get("progression_type")),
            sequence_order: Number(form.get("sequence_order")),
          },
        }),
  };
}
