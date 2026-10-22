import { useState } from "react";
import { redirect, useNavigation, useSubmit } from "react-router";

import { FormActions } from "~/components/layout/form-actions";
import { BackHeader } from "~/components/layout/headers";
import { actionBodyFromForm, draftToForm, emptyDraft, type ActionDraft } from "~/components/routines/action-draft";
import { ActionEditor } from "~/components/routines/action-editor";
import { Button, ButtonLink } from "~/components/ui/button";
import { Heading, Text } from "~/components/ui/typography";
import { api, attempt, or404 } from "~/lib/api.server";
import { today } from "~/lib/dates";
import type { ProgressiveAction } from "~/lib/models";
import type { Route } from "./+types/action-new";

export const meta: Route.MetaFunction = () => [{ title: "New action · Days" }];

export async function loader({ request, params }: Route.LoaderArgs) {
  const client = api(request);
  const [routine, actions] = await Promise.all([
    or404(client.getRoutine(params.routineId)),
    or404(client.listActions(params.routineId)),
  ]);
  return {
    routine,
    siblings: actions.filter((a): a is ProgressiveAction => a.mode === "progressive"),
    today: today(),
  };
}

export async function action({ request, params }: Route.ActionArgs) {
  const result = await attempt(api(request).createAction(params.routineId, actionBodyFromForm(await request.formData())));
  return result.ok ? redirect(`/routines/${params.routineId}`) : result;
}

export default function ActionNew({ loaderData, actionData }: Route.ComponentProps) {
  const { routine, siblings, today } = loaderData;
  const [draft, setDraft] = useState<ActionDraft>(() => ({
    ...emptyDraft(),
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
          startDate={today}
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
