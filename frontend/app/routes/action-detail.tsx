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
import { api, attempt, or404 } from "~/lib/api";
import { dateKeyIn, formatLongDate } from "~/lib/dates";
import type { ProgressiveAction } from "~/lib/models";
import { invalidate, load, queries } from "~/lib/queries";
import type { Route } from "./+types/action-detail";

export const meta: Route.MetaFunction = ({ loaderData }) => [{ title: `${loaderData?.action.name ?? "Action"} · Days` }];

export async function clientLoader({ params }: Route.ClientLoaderArgs) {
  const [routine, action, actions, profile] = await Promise.all([
    or404(load(queries.routine(params.routineId))),
    or404(load(queries.action(params.actionId))),
    or404(load(queries.routineActions(params.routineId))),
    load(queries.profile()),
  ]);
  if (action.routine_id !== routine.routine_id) throw data("Action not found", { status: 404 });

  return {
    routine,
    action,
    siblings: actions.filter(
      (a): a is ProgressiveAction => a.mode === "progressive" && a.action_id !== action.action_id,
    ),
    today: profile.today,
    // The day it was added, in the user's timezone.
    addedOn: dateKeyIn(action.created_at, profile.timezone),
  };
}

export async function clientAction({ request, params }: Route.ClientActionArgs) {
  const form = await request.formData();

  if (form.get("intent") === "delete") {
    await api.deleteAction(params.actionId);
    await invalidate("action");
    return redirect(`/routines/${params.routineId}`);
  }
  const result = await attempt(api.updateAction(params.actionId, actionBodyFromForm(form)));
  await invalidate("action");
  return result;
}

const AUTOSAVE_DELAY = 600;

export default function ActionDetail({ loaderData }: Route.ComponentProps) {
  const fetcher = useFetcher<typeof clientAction>();
  const { routine, action: current, siblings, today, addedOn } = loaderData;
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
        <Text>Changes save automatically. Added {formatLongDate(addedOn)}.</Text>
      </div>

      <div className="space-y-10">
        <ActionEditor
          draft={draft}
          onChange={(patch) => {
            typingOnly.current = Object.keys(patch).every((k) => k === "name");
            update(patch);
          }}
          siblings={siblings}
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
