import { Check } from "lucide-react";
import { useState } from "react";
import { Form, Link, redirect, useNavigation } from "react-router";

import { FormActions } from "~/components/layout/form-actions";
import { BackHeader } from "~/components/layout/headers";
import { RoutineRow } from "~/components/routines/routine-row";
import { Button, ButtonLink } from "~/components/ui/button";
import { chip } from "~/components/ui/chip";
import { Field, Input, Textarea } from "~/components/ui/field";
import { Heading, Text } from "~/components/ui/typography";
import { api, attempt } from "~/lib/api";
import { invalidate, load, queries } from "~/lib/queries";
import type { Route } from "./+types/routine-new";
import { prefetchHandlers } from "~/lib/queries";

export const meta: Route.MetaFunction = () => [{ title: "New routine · Days" }];

const DEFAULT_CATEGORIES = ["Personal Growth", "Health", "Chores", "Work"];

export async function clientLoader() {
  const routines = await load(queries.routines());
  return { categories: [...new Set([...routines.map((r) => r.category), ...DEFAULT_CATEGORIES])].sort() };
}

export async function clientAction({ request }: Route.ClientActionArgs) {
  const form = await request.formData();
  const result = await attempt(
    api.createRoutine({
      name: String(form.get("name") ?? ""),
      description: String(form.get("description") ?? ""),
      category: String(form.get("category") ?? ""),
    }),
  );
  if (!result.ok) return result;
  await invalidate("routineTree");
  return redirect(`/routines/${result.value.routine_id}`);
}

export default function RoutineNew({ loaderData, actionData }: Route.ComponentProps) {
  const [values, setValues] = useState({ name: "", description: "", category: "" });
  const set = (field: keyof typeof values) => (value: string) => setValues((v) => ({ ...v, [field]: value }));
  const saving = useNavigation().state === "submitting";

  return (
    <>
      <BackHeader to="/routines" label="Routines" />
      <div className="mb-8 space-y-1">
        <Heading size="page">New routine</Heading>
        <Text>
          Group related actions under one topic. You'll add actions next.{" "}
          <Link
            to="/routines/templates"
            prefetch="intent"
            {...prefetchHandlers("/routines/templates")}
            className="font-medium text-text-link hover:underline">
            Or start from a template
          </Link>
          .
        </Text>
      </div>

      <Form method="post" className="space-y-8">
        <div className="space-y-5">
          <Field label="Name" htmlFor="name" error={actionData?.ok === false ? actionData.error : undefined}>
            <Input
              id="name"
              name="name"
              size="lg"
              required
              autoFocus
              autoComplete="off"
              placeholder="e.g. Learning"
              value={values.name}
              onChange={(e) => set("name")(e.target.value)}
              invalid={actionData?.ok === false}
            />
          </Field>

          <Field label="Description" htmlFor="description" optional hint="What is this routine for?">
            <Textarea
              id="description"
              name="description"
              rows={3}
              placeholder="Daily self-improvement and skill development"
              value={values.description}
              onChange={(e) => set("description")(e.target.value)}
            />
          </Field>

          <Field label="Category" htmlFor="category" hint="Pick one or type your own.">
            <Input
              id="category"
              name="category"
              list="category-options"
              autoComplete="off"
              placeholder="e.g. Personal Growth"
              value={values.category}
              onChange={(e) => set("category")(e.target.value)}
            />
            <datalist id="category-options">
              {loaderData.categories.map((c) => (
                <option key={c} value={c} />
              ))}
            </datalist>
            <div className="flex flex-wrap gap-2 pt-1">
              {loaderData.categories.map((c) => (
                <button
                  key={c}
                  type="button"
                  aria-pressed={values.category === c}
                  onClick={() => set("category")(values.category === c ? "" : c)}
                  className={chip({ selected: values.category === c })}
                >
                  {values.category === c && <Check aria-hidden />}
                  {c}
                </button>
              ))}
            </div>
          </Field>
        </div>

        <section aria-label="Preview" className="space-y-3">
          <Heading size="eyebrow">Preview</Heading>
          <div aria-hidden className="overflow-hidden rounded-card border border-dashed border-border-dashed bg-surface-secondary">
            <RoutineRow routine={{ ...values, is_paused: false }} actionCount={0} />
          </div>
        </section>

        <FormActions>
          <ButtonLink to="/routines" intent="ghost">
            Cancel
          </ButtonLink>
          <Button type="submit" intent="primary" disabled={saving}>
            {saving ? "Creating…" : "Create routine"}
          </Button>
        </FormActions>
      </Form>
    </>
  );
}
