import type { ReactNode } from "react";

/** Form buttons: pinned above the home indicator on phones, inline from md up. */
export function FormActions({ children }: { children: ReactNode }) {
  return (
    <div
      className={[
        "sticky bottom-0 z-10 -mx-4 mt-8 flex justify-end gap-2 border-t border-border-subtle bg-background/95 px-4 pt-3 backdrop-blur",
        "pb-[calc(0.75rem+env(safe-area-inset-bottom))] [&>*]:flex-1 md:[&>*]:flex-none",
        "md:static md:mx-0 md:border-0 md:bg-transparent md:p-0 md:backdrop-blur-none",
      ].join(" ")}
    >
      {children}
    </div>
  );
}
