import { Layers, Plus } from "lucide-react";
import { Link } from "react-router";

import { PageHeader } from "~/components/layout/headers";
import { RoutineRow } from "~/components/routines/routine-row";
import { ButtonLink } from "~/components/ui/button";
import { chip } from "~/components/ui/chip";
import { EmptyState } from "~/components/ui/empty-state";
import { api } from "~/lib/api.server";
import type { Route } from "./+types/routines";

export const meta: Route.MetaFunction = () => [{ title: "Routines · Days" }];

export async function loader({ request }: Route.LoaderArgs) {
  const client = api(request);
  const routines = await client.listRoutines();
  const actions = await client.listAllActions(routines);
  const category = new URL(request.url).searchParams.get("category");

  const categories = [...new Set(routines.map((r) => r.category))].sort();
  const rows = routines
    .filter((r) => !category || r.category === category)
    .map((routine) => ({
      routine,
      actionCount: actions.filter((a) => a.routine_id === routine.routine_id).length,
    }))
    // Paused routines go last.
    .sort((a, b) => Number(a.routine.is_paused) - Number(b.routine.is_paused));

  return { rows, categories, category, total: routines.length };
}

export default function Routines({ loaderData }: Route.ComponentProps) {
  const { rows, categories, category, total } = loaderData;

  return (
    <>
      <PageHeader
        title="Routines"
        subtitle={`${total} ${total === 1 ? "routine" : "routines"}`}
        action={
          <ButtonLink to="/routines/new" intent="primary">
            <Plus />
            New routine
          </ButtonLink>
        }
      />

      {total === 0 ? (
        <EmptyState
          icon={<Layers />}
          title="No routines yet"
          description="A routine groups related actions, like Learning or Fitness."
          action={
            <ButtonLink to="/routines/new" intent="primary">
              Create your first routine
            </ButtonLink>
          }
        />
      ) : (
        <>
          {categories.length > 1 && (
            <nav aria-label="Filter by category" className="-mx-4 mb-4 flex gap-2 overflow-x-auto px-4 pb-1 md:mx-0 md:px-0">
              <Link to="/routines" className={chip({ selected: !category })} aria-current={!category ? "page" : undefined}>
                All
              </Link>
              {categories.map((c) => (
                <Link
                  key={c}
                  to={`/routines?category=${encodeURIComponent(c)}`}
                  className={chip({ selected: category === c })}
                  aria-current={category === c ? "page" : undefined}
                >
                  {c}
                </Link>
              ))}
            </nav>
          )}
          <ul className="divide-y divide-border-subtle overflow-hidden rounded-card border border-border">
            {rows.map(({ routine, actionCount }) => (
              <li key={routine.routine_id}>
                <RoutineRow routine={routine} actionCount={actionCount} to={`/routines/${routine.routine_id}`} />
              </li>
            ))}
          </ul>
        </>
      )}
    </>
  );
}
