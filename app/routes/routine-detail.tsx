import { ListPlus, Pause, Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import { Form, redirect, useFetcher, useNavigation } from "react-router";

import { BackHeader } from "~/components/layout/headers";
import { ProgressSequence, RepetitiveList } from "~/components/routines/action-list";
import { Button, ButtonLink } from "~/components/ui/button";
import { Dialog } from "~/components/ui/dialog";
import { EmptyState } from "~/components/ui/empty-state";
import { InlineEdit } from "~/components/ui/inline-edit";
import { SaveIndicator, saveStateOf } from "~/components/ui/save-indicator";
import { Switch } from "~/components/ui/switch";
import { Heading, Text } from "~/components/ui/typography";
import { api, attempt, or404 } from "~/lib/api.server";
import { formatLongDate } from "~/lib/dates";
import type { ProgressionType, ProgressiveAction, RepetitiveAction, Routine } from "~/lib/models";
import { bySequence, PROGRESSION_LABEL } from "~/lib/schedule";
import type { Route } from "./+types/routine-detail";

export const meta: Route.MetaFunction = ({ loaderData }) => [{ title: `${loaderData?.routine.name ?? "Routine"} · Days` }];

export async function loader({ request, params }: Route.LoaderArgs) {
  const client = api(request);
  const [routine, actions, routines] = await Promise.all([
    or404(client.getRoutine(params.routineId)),
    or404(client.listActions(params.routineId)),
    client.listRoutines(),
  ]);

  const progressive = actions.filter((a): a is ProgressiveAction => a.mode === "progressive").sort(bySequence);
  const sequences = (["on_after_another", "each_action_per_day"] as ProgressionType[])
    .map((type) => ({ type, steps: progressive.filter((a) => a.progressive_config.progression_type === type) }))
    .filter((s) => s.steps.length > 0);

  return {
    routine,
    repetitive: actions.filter((a): a is RepetitiveAction => a.mode === "repetitive"),
    sequences,
    actionCount: actions.length,
    categories: [...new Set(routines.map((r) => r.category))].sort(),
  };
}

export async function action({ request, params }: Route.ActionArgs) {
  const form = await request.formData();
  const client = api(request);

  if (form.get("intent") === "delete") {
    await client.deleteRoutine(params.routineId);
    return redirect("/routines");
  }

  const patch: Partial<Routine> = {};
  for (const field of ["name", "description", "category"] as const) {
    if (form.has(field)) patch[field] = String(form.get(field));
  }
  if (form.has("is_paused")) patch.is_paused = form.get("is_paused") === "true";
  return attempt(client.updateRoutine(params.routineId, patch));
}

export default function RoutineDetail({ loaderData }: Route.ComponentProps) {
  const { routine, repetitive, sequences, actionCount, categories } = loaderData;
  const fetcher = useFetcher<typeof action>({ key: `routine:${routine.routine_id}` });
  const [confirmDelete, setConfirmDelete] = useState(false);
  const deleting = useNavigation().formData?.get("intent") === "delete";

  const save = (fields: Record<string, string>) => fetcher.submit(fields, { method: "post" });
  // Optimistic pause state while the toggle saves.
  const isPaused = fetcher.formData?.has("is_paused") ? fetcher.formData.get("is_paused") === "true" : routine.is_paused;
  const addHref = `/routines/${routine.routine_id}/actions/new`;

  return (
    <>
      <BackHeader to="/routines" label="Routines" trailing={<SaveIndicator state={saveStateOf(fetcher)} />} />

      <header className="space-y-1">
        <InlineEdit variant="title" label="Routine name" value={routine.name} onSave={(name) => save({ name })} required />
        <InlineEdit
          variant="body"
          multiline
          label="Description"
          placeholder="Add a description"
          value={routine.description}
          onSave={(description) => save({ description })}
        />
      </header>

      <dl className="mt-6 divide-y divide-border-subtle rounded-card border border-border px-4">
        <div className="flex min-h-14 items-center justify-between gap-4 py-2">
          <dt>
            <label htmlFor="routine-category" className="text-sm text-text-secondary">
              Category
            </label>
          </dt>
          <dd className="w-1/2 text-right [&_input]:text-right">
            <InlineEdit
              id="routine-category"
              label="Category"
              list="routine-categories"
              placeholder="None"
              value={routine.category}
              onSave={(category) => save({ category })}
            />
            <datalist id="routine-categories">
              {categories.map((c) => (
                <option key={c} value={c} />
              ))}
            </datalist>
          </dd>
        </div>
        <div className="flex min-h-14 items-center justify-between gap-4 py-2">
          <dt id="routine-active-label" className="text-sm text-text-secondary">
            Active
          </dt>
          <dd className="flex items-center gap-3">
            <Text size="xs" tone="muted">
              {isPaused ? "Paused" : "On"}
            </Text>
            <Switch
              aria-labelledby="routine-active-label"
              checked={!isPaused}
              onCheckedChange={(on) => save({ is_paused: String(!on) })}
            />
          </dd>
        </div>
        <div className="flex min-h-14 items-center justify-between gap-4 py-2">
          <dt className="text-sm text-text-secondary">Created</dt>
          <dd className="text-sm text-text-primary">{formatLongDate(routine.created_at.slice(0, 10))}</dd>
        </div>
      </dl>

      {isPaused && (
        <div className="mt-4 flex items-start gap-3 rounded-card bg-warning-bg p-4 text-sm text-warning-text">
          <Pause aria-hidden className="mt-0.5 size-4 shrink-0" />
          <p>This routine is paused. Its actions won't appear in Daily Actions until you turn it back on.</p>
        </div>
      )}

      <section aria-labelledby="actions-heading" className="mt-10 space-y-6">
        <div className="flex items-center justify-between gap-4">
          <Heading id="actions-heading">
            Actions <span className="font-normal text-text-muted">{actionCount}</span>
          </Heading>
          {actionCount > 0 && (
            <ButtonLink to={addHref} size="sm">
              <Plus />
              Add action
            </ButtonLink>
          )}
        </div>

        {actionCount === 0 ? (
          <EmptyState
            icon={<ListPlus />}
            title="No actions yet"
            description="Add a repeating habit, or a sequence of steps to work through."
            action={
              <ButtonLink to={addHref} intent="primary">
                <Plus />
                Add action
              </ButtonLink>
            }
          />
        ) : (
          <>
            {repetitive.length > 0 && (
              <div className="space-y-3">
                <Heading size="eyebrow" as="h3" className="px-1">
                  Repeating
                </Heading>
                <RepetitiveList actions={repetitive} />
              </div>
            )}
            {sequences.map(({ type, steps }) => (
              <div key={type} className="space-y-3">
                <Heading size="eyebrow" as="h3" className="px-1">
                  Sequence · {PROGRESSION_LABEL[type]}
                </Heading>
                <ProgressSequence steps={steps} />
              </div>
            ))}
          </>
        )}
      </section>

      <section aria-label="Danger zone" className="mt-12 border-t border-border-subtle pt-6">
        <Button intent="danger-ghost" className="-ml-4" onClick={() => setConfirmDelete(true)}>
          <Trash2 />
          Delete routine
        </Button>
      </section>

      <Dialog
        open={confirmDelete}
        onClose={() => setConfirmDelete(false)}
        title={`Delete "${routine.name}"?`}
        description={`This removes the routine, its ${actionCount} ${actionCount === 1 ? "action" : "actions"} and their checklist history. This can't be undone.`}
        footer={
          <>
            <Button intent="ghost" onClick={() => setConfirmDelete(false)}>
              Cancel
            </Button>
            <Form method="post">
              <Button type="submit" name="intent" value="delete" intent="danger" block disabled={deleting}>
                {deleting ? "Deleting…" : "Delete routine"}
              </Button>
            </Form>
          </>
        }
      />
    </>
  );
}
