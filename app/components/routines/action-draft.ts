import type { Action, ActionMode, ActionStatus, ProgressionType, TimeGap } from "~/lib/models";

/** Flat, form-friendly shape of an action being created or edited. */
export interface ActionDraft {
  name: string;
  mode: ActionMode;
  status: ActionStatus;
  time_gap: TimeGap;
  interval_value: number;
  progression_type: ProgressionType;
  sequence_order: number;
}

export function emptyDraft(): ActionDraft {
  return {
    name: "",
    mode: "repetitive",
    status: "active",
    time_gap: "daily",
    interval_value: 1,
    progression_type: "on_after_another",
    sequence_order: 1,
  };
}

export function draftFromAction(action: Action): ActionDraft {
  return {
    ...emptyDraft(),
    name: action.name,
    mode: action.mode,
    status: action.status,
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
