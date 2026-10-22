import { CircleAlert, SearchX } from "lucide-react";
import { isRouteErrorResponse } from "react-router";

import { ButtonLink } from "~/components/ui/button";
import { EmptyState } from "~/components/ui/empty-state";

export function ErrorView({ error }: { error: unknown }) {
  const notFound = isRouteErrorResponse(error) && error.status === 404;
  const details =
    import.meta.env.DEV && error instanceof Error
      ? error.message
      : notFound
        ? "It may have been deleted, or the link is wrong."
        : "Something went wrong. Try again in a moment.";

  return (
    <div className="space-y-4">
      <EmptyState
        icon={notFound ? <SearchX /> : <CircleAlert />}
        title={notFound ? "Not found" : "Something went wrong"}
        description={details}
        action={
          <ButtonLink to="/today" intent="secondary">
            Back to today
          </ButtonLink>
        }
      />
      {import.meta.env.DEV && error instanceof Error && error.stack && (
        <pre className="overflow-x-auto rounded-card bg-surface-secondary p-4 text-xs text-text-secondary">
          <code>{error.stack}</code>
        </pre>
      )}
    </div>
  );
}
