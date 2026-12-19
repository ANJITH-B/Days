import { Plus } from "lucide-react";
import { Form, redirect, useNavigation } from "react-router";

import { BackHeader } from "~/components/layout/headers";
import { Tag } from "~/components/ui/badge";
import { Button } from "~/components/ui/button";
import { Heading, Text } from "~/components/ui/typography";
import { api, attempt } from "~/lib/api";
import { invalidate, load, queries } from "~/lib/queries";
import type { ProgressionType, RoutineTemplate, TemplateAction } from "~/lib/models";
import { describeRepetitive, PROGRESSION_LABEL } from "~/lib/schedule";
import type { Route } from "./+types/routine-templates";

export const meta: Route.MetaFunction = () => [{ title: "Templates · Days" }];

export async function clientLoader() {
  const [templates, routines] = await Promise.all([load(queries.templates()), load(queries.routines())]);
  return { templates, existingNames: [...new Set(routines.map((r) => r.name))] };
}

export async function clientAction({ request }: Route.ClientActionArgs) {
  const form = await request.formData();
  const result = await attempt(api.applyTemplate(String(form.get("template_id"))));
  if (!result.ok) return result;
  await invalidate("routineTree");
  // Straight to the new routine, where everything can be edited.
  return redirect(`/routines/${result.value.routine_id}`);
}

export default function RoutineTemplates({ loaderData, actionData }: Route.ComponentProps) {
  const { templates, existingNames } = loaderData;
  const navigation = useNavigation();
  const adding = navigation.state !== "idle" ? navigation.formData?.get("template_id") : null;

  return (
    <>
      <BackHeader to="/routines" label="Routines" />
      <div className="mb-8 space-y-1">
        <Heading size="page">Start from a template</Heading>
        <Text>Add an example routine with its actions, then change anything you like.</Text>
      </div>

      {actionData?.ok === false && (
        <Text tone="danger" role="alert" className="mb-4">
          {actionData.error}
        </Text>
      )}

      <ul className="space-y-4">
        {templates.map((template) => (
          <li key={template.template_id}>
            <TemplateCard
              template={template}
              alreadyAdded={existingNames.includes(template.name)}
              adding={adding === template.template_id}
              disabled={adding != null}
            />
          </li>
        ))}
      </ul>
    </>
  );
}

function TemplateCard({
  template,
  alreadyAdded,
  adding,
  disabled,
}: {
  template: RoutineTemplate;
  alreadyAdded: boolean;
  adding: boolean;
  disabled: boolean;
}) {
  const headingId = `template-${template.template_id}`;
  return (
    <article aria-labelledby={headingId} className="space-y-4 rounded-card border border-border p-5">
      <div className="space-y-1">
        <div className="flex items-center justify-between gap-3">
          <Heading size="item" id={headingId}>
            {template.name}
          </Heading>
          <Tag>{template.category}</Tag>
        </div>
        <Text size="sm">{template.description}</Text>
      </div>

      <ul className="space-y-1.5">
        {summarize(template.actions).map((line) => (
          <li key={line.name} className="flex items-baseline justify-between gap-3 text-sm">
            <span className="min-w-0 truncate text-text-primary">{line.name}</span>
            <span className="shrink-0 text-xs text-text-muted">{line.schedule}</span>
          </li>
        ))}
      </ul>

      <Form method="post" className="flex items-center justify-between gap-3 border-t border-border-subtle pt-4">
        <Text size="xs" tone="muted">
          {alreadyAdded ? `You already have a routine named “${template.name}”.` : `${template.actions.length} actions`}
        </Text>
        <input type="hidden" name="template_id" value={template.template_id} />
        <Button type="submit" size="sm" disabled={disabled}>
          <Plus />
          {adding ? "Adding…" : alreadyAdded ? "Add another" : "Add routine"}
        </Button>
      </Form>
    </article>
  );
}

/** One line per repetitive action, and one per progressive sequence (they can be long). */
function summarize(actions: TemplateAction[]): { name: string; schedule: string }[] {
  const lines: { name: string; schedule: string }[] = [];
  const sequences = new Map<ProgressionType, string[]>();

  for (const action of actions) {
    if (action.mode === "repetitive") {
      lines.push({ name: action.name, schedule: describeRepetitive(action.repetitive_config) });
    } else {
      const type = action.progressive_config.progression_type;
      sequences.set(type, [...(sequences.get(type) ?? []), action.name]);
    }
  }
  for (const [type, names] of sequences) {
    lines.push({
      name: names.length === 1 ? names[0] : `${names[0]} → ${names.length - 1} more`,
      schedule: `${names.length} steps · ${PROGRESSION_LABEL[type]}`,
    });
  }
  return lines;
}
