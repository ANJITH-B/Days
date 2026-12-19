import { useSuspenseQuery } from "@tanstack/react-query";
import { Layers, Plus } from "lucide-react";
import { Link } from "react-router";

import { PageHeader } from "~/components/layout/headers";
import { RoutineRow } from "~/components/routines/routine-row";
import { ButtonLink } from "~/components/ui/button";
import { chip } from "~/components/ui/chip";
import { EmptyState } from "~/components/ui/empty-state";
import { load, prefetchHandlers, queries } from "~/lib/queries";
import type { Route } from "./+types/routines";

export const meta: Route.MetaFunction = () => [{ title: "Routines · Days" }];

export async function clientLoader({ request }: Route.ClientLoaderArgs) {
  await Promise.all([load(queries.routines()), load(queries.actions())]);
  return { category: new URL(request.url).searchParams.get("category") };
}

function useRoutineList(category: string | null) {
  const { data: routines } = useSuspenseQuery(queries.routines());
  const { data: actions } = useSuspenseQuery(queries.actions());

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
  const { rows, categories, category, total } = useRoutineList(loaderData.category);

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
          description="A routine groups related actions, like Learning or Fitness. Start from scratch or from an example."
          action={
            <div className="flex flex-wrap justify-center gap-2">
              <ButtonLink to="/routines/new" intent="primary">
                Create your first routine
              </ButtonLink>
              <ButtonLink to="/routines/templates">Browse templates</ButtonLink>
            </div>
          }
        />
      ) : (
        <>
          {categories.length > 1 && (
            <nav aria-label="Filter by category" className="-mx-4 mb-4 flex gap-2 overflow-x-auto px-4 pb-1 md:mx-0 md:px-0">
              <Link to="/routines" {...prefetchHandlers("/routines")} className={chip({ selected: !category })} aria-current={!category ? "page" : undefined}>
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
