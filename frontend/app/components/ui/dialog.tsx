import { X } from "lucide-react";
import { useEffect, useId, useRef, type ReactNode } from "react";

import { tv } from "~/lib/tv";
import { Button } from "./button";
import { Heading, Text } from "./typography";

export const dialog = tv({
  slots: {
    root: [
      "text-text-primary backdrop:bg-overlay",
      // Bottom sheet on phones, centered card from md up.
      "m-0 mt-auto w-full max-w-none rounded-t-card bg-surface p-0 shadow-popover",
      "md:m-auto md:max-w-md md:rounded-card",
    ],
    panel: "space-y-5 p-5 pb-[calc(1.25rem+env(safe-area-inset-bottom))] md:p-6",
    header: "flex items-start justify-between gap-4",
    footer: "flex flex-col-reverse gap-2 sm:flex-row sm:justify-end",
  },
});

/** Native <dialog>: focus trapping, Esc and the top layer come from the browser. */
export function Dialog({
  open,
  onClose,
  title,
  description,
  children,
  footer,
}: {
  open: boolean;
  onClose: () => void;
  title: ReactNode;
  description?: ReactNode;
  children?: ReactNode;
  footer?: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  const titleId = useId();
  const styles = dialog();

  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    if (open && !element.open) element.showModal();
    if (!open && element.open) element.close();
  }, [open]);

  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onClose={onClose}
      // Clicks on the backdrop land on the <dialog> itself.
      onClick={(event) => event.target === ref.current && onClose()}
      className={styles.root()}
    >
      <div className={styles.panel()}>
        <div className={styles.header()}>
          <div className="space-y-1">
            <Heading id={titleId} size="section">
              {title}
            </Heading>
            {description && <Text>{description}</Text>}
          </div>
          <Button intent="ghost" size="icon" aria-label="Close" onClick={onClose} className="-mt-2 -mr-2">
            <X />
          </Button>
        </div>
        {children}
        {footer && <div className={styles.footer()}>{footer}</div>}
      </div>
    </dialog>
  );
}
