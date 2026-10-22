import { CircleCheck, Trash2 } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { data, Form, redirect, useFetcher, useNavigation } from "react-router";

import { BackHeader } from "~/components/layout/headers";
import { actionBodyFromForm, draftFromAction, draftToForm, type ActionDraft } from "~/components/routines/action-draft";
import { ActionEditor, EditorSection } from "~/components/routines/action-editor";
import { Button } from "~/components/ui/button";
import { SegmentedControl } from "~/components/ui/choice";
import { Dialog } from "~/components/ui/dialog";
import { SaveIndicator, saveStateOf } from "~/components/ui/save-indicator";
import { Heading, Text } from "~/components/ui/typography";
import { api, attempt, or404 } from "~/lib/api.server";
import { formatLongDate, today } from "~/lib/dates";
import type { ProgressiveAction } from "~/lib/models";
import type { Route } from "./+types/action-detail";

export const meta: Route.MetaFunction = ({ loaderData }) => [{ title: `${loaderData?.action.name ?? "Action"} · Days` }];

export async function loader({ request, params }: Route.LoaderArgs) {
  const client = api(request);
  const [routine, action] = await Promise.all([
    or404(client.getRoutine(params.routineId)),
    or404(client.getAction(params.actionId)),
  ]);
  if (action.routine_id !== routine.routine_id) throw data("Action not found", { status: 404 });

  const actions = await client.listActions(routine.routine_id);
  return {
    routine,
    action,
    siblings: actions.filter(
      (a): a is ProgressiveAction => a.mode === "progressive" && a.action_id !== action.action_id,
    ),
    today: today(),
  };
}

export async function action({ request, params }: Route.ActionArgs) {
  const form = await request.formData();
  const client = api(request);

  if (form.get("intent") === "delete") {
    await client.deleteAction(params.actionId);
    return redirect(`/routines/${params.routineId}`);
  }
  return attempt(client.updateAction(params.actionId, actionBodyFromForm(form)));
}

const AUTOSAVE_DELAY = 600;

export default function ActionDetail({ loaderData }: Route.ComponentProps) {
  const fetcher = useFetcher<typeof action>();
  const { routine, action: current, siblings, today } = loaderData;
  const [draft, setDraft] = useState<ActionDraft>(() => draftFromAction(current));
  const [confirmDelete, setConfirmDelete] = useState(false);
  const deleting = useNavigation().formData?.get("intent") === "delete";
  const lastSaved = useRef(JSON.stringify(draftFromAction(current)));

  // Autosave: typing waits for a pause; choices save right away.
  const update = (patch: Partial<ActionDraft>) => setDraft((d) => ({ ...d, ...patch }));
  const typingOnly = useRef(false);
  useEffect(() => {
    const serialized = JSON.stringify(draft);
    if (serialized === lastSaved.current || !draft.name.trim()) return;
    const timer = setTimeout(
      () => {
        lastSaved.current = serialized;
        fetcher.submit(draftToForm(draft), { method: "post" });
      },
      typingOnly.current ? AUTOSAVE_DELAY : 0,
    );
    return () => clearTimeout(timer);
  }, [draft]);

  const backTo = `/routines/${routine.routine_id}`;
  const saveState = !draft.name.trim() ? { status: "error" as const, message: "Name is required" } : saveStateOf(fetcher);

  return (
    <>
      <BackHeader to={backTo} label={routine.name} trailing={<SaveIndicator state={saveState} />} />
      <div className="mb-8 space-y-1">
        <Heading size="page">Edit action</Heading>
        <Text>Changes save automatically. Added {formatLongDate(current.created_at.slice(0, 10))}.</Text>
      </div>

      <div className="space-y-10">
        <ActionEditor
          draft={draft}
          onChange={(patch) => {
            typingOnly.current = Object.keys(patch).every((k) => k === "name");
            update(patch);
          }}
          siblings={siblings}
          startDate={current.created_at.slice(0, 10)}
          today={today}
          nameError={fetcher.data?.ok === false ? fetcher.data.error : undefined}
        />

        <EditorSection
          title="Status"
          description={
            draft.status === "completed"
              ? "This step is done, so the next one in the sequence is unlocked."
              : "Paused actions stay in the routine but skip your checklist."
          }
        >
          {draft.status === "completed" ? (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-card bg-success-bg p-4">
              <Text tone="success" weight="medium" className="flex items-center gap-2">
                <CircleCheck aria-hidden className="size-4" />
                Completed
              </Text>
              <Button size="sm" onClick={() => update({ status: "active" })}>
                Mark as not done
              </Button>
            </div>
          ) : (
            <SegmentedControl
              name="status"
              label="Status"
              value={draft.status}
              onChange={(status) => {
                typingOnly.current = false;
                update({ status });
              }}
              options={[
                { value: "active", label: "Active" },
                { value: "paused", label: "Paused" },
              ]}
            />
          )}
        </EditorSection>

        <section aria-label="Danger zone" className="border-t border-border-subtle pt-6">
          <Button intent="danger-ghost" className="-ml-4" onClick={() => setConfirmDelete(true)}>
            <Trash2 />
            Delete action
          </Button>
        </section>
      </div>

      <Dialog
        open={confirmDelete}
        onClose={() => setConfirmDelete(false)}
        title={`Delete "${current.name}"?`}
        description="Its checklist history will be removed too. This can't be undone."
        footer={
          <>
            <Button intent="ghost" onClick={() => setConfirmDelete(false)}>
              Cancel
            </Button>
            <Form method="post">
              <Button type="submit" name="intent" value="delete" intent="danger" block disabled={deleting}>
                {deleting ? "Deleting…" : "Delete action"}
              </Button>
            </Form>
          </>
        }
      />
    </>
  );
}
