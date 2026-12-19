import { useState } from "react";
import { redirect, useNavigation, useSubmit } from "react-router";

import { FormActions } from "~/components/layout/form-actions";
import { BackHeader } from "~/components/layout/headers";
import { actionBodyFromForm, draftToForm, emptyDraft, type ActionDraft } from "~/components/routines/action-draft";
import { ActionEditor } from "~/components/routines/action-editor";
import { Button, ButtonLink } from "~/components/ui/button";
import { Heading, Text } from "~/components/ui/typography";
import { api, attempt, or404 } from "~/lib/api";
import type { ProgressiveAction } from "~/lib/models";
import { invalidate, load, queries } from "~/lib/queries";
import type { Route } from "./+types/action-new";

export const meta: Route.MetaFunction = () => [{ title: "New action · Days" }];

export async function clientLoader({ params }: Route.ClientLoaderArgs) {
  const [routine, actions, profile] = await Promise.all([
    or404(load(queries.routine(params.routineId))),
    or404(load(queries.routineActions(params.routineId))),
    load(queries.profile()),
  ]);
  return {
    routine,
    siblings: actions.filter((a): a is ProgressiveAction => a.mode === "progressive"),
    today: profile.today,
  };
}

export async function clientAction({ request, params }: Route.ClientActionArgs) {
  const result = await attempt(api.createAction(params.routineId, actionBodyFromForm(await request.formData())));
  if (!result.ok) return result;
  await invalidate("action");
  return redirect(`/routines/${params.routineId}`);
}

export default function ActionNew({ loaderData, actionData }: Route.ComponentProps) {
  const { routine, siblings, today } = loaderData;
  const [draft, setDraft] = useState<ActionDraft>(() => ({
    ...emptyDraft(today),
    // Default new steps to the end of the sequence.
    sequence_order: siblings.filter((s) => s.progressive_config.progression_type === "on_after_another").length + 1,
  }));
  const submit = useSubmit();
  const saving = useNavigation().state === "submitting";
  const backTo = `/routines/${routine.routine_id}`;

  return (
    <>
      <BackHeader to={backTo} label={routine.name} />
      <div className="mb-8 space-y-1">
        <Heading size="page">New action</Heading>
        <Text>Something you'll do as part of {routine.name}.</Text>
      </div>

      <form
        onSubmit={(event) => {
          event.preventDefault();
          submit(draftToForm(draft), { method: "post" });
        }}
      >
        <ActionEditor
          draft={draft}
          onChange={(patch) => setDraft((d) => ({ ...d, ...patch }))}
          siblings={siblings}
          today={today}
          nameError={actionData?.ok === false ? actionData.error : undefined}
          autoFocus
        />
        <FormActions>
          <ButtonLink to={backTo} intent="ghost">
            Cancel
          </ButtonLink>
          <Button type="submit" intent="primary" disabled={saving || !draft.name.trim()}>
            {saving ? "Adding…" : "Add action"}
          </Button>
        </FormActions>
      </form>
    </>
  );
}
