import { CircleAlert, CircleCheck, LoaderCircle } from "lucide-react";

import { tv } from "~/lib/tv";

export type SaveState = { status: "idle" } | { status: "saving" } | { status: "saved" } | { status: "error"; message: string };

export const saveIndicator = tv({
  base: "inline-flex items-center gap-1.5 text-xs font-medium [&_svg]:size-3.5",
  variants: {
    status: {
      idle: "invisible",
      saving: "text-text-muted [&_svg]:animate-spin motion-reduce:[&_svg]:animate-none",
      saved: "text-success-text",
      error: "text-danger-text",
    },
  },
});

/** Quiet confirmation for autosaving screens. */
export function SaveIndicator({ state }: { state: SaveState }) {
  return (
    <span role="status" aria-live="polite" className={saveIndicator({ status: state.status })}>
      {state.status === "saving" && (
        <>
          <LoaderCircle aria-hidden /> Saving…
        </>
      )}
      {state.status === "saved" && (
        <>
          <CircleCheck aria-hidden /> Saved
        </>
      )}
      {state.status === "error" && (
        <>
          <CircleAlert aria-hidden /> {state.message}
        </>
      )}
    </span>
  );
}

/** Derives a save state from a fetcher whose action returns `attempt()` results. */
export function saveStateOf(fetcher: { state: string; data?: unknown }): SaveState {
  if (fetcher.state !== "idle") return { status: "saving" };
  const data = fetcher.data as { ok: boolean; error?: string } | undefined;
  if (!data) return { status: "idle" };
  return data.ok ? { status: "saved" } : { status: "error", message: data.error ?? "Couldn't save" };
}
