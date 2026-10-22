import { ChevronLeft } from "lucide-react";
import type { ReactNode } from "react";

import { ButtonLink } from "~/components/ui/button";
import { Heading, Text } from "~/components/ui/typography";
import { tv } from "~/lib/tv";

export const pageHeader = tv({
  slots: {
    root: "mb-6 flex items-end justify-between gap-4 md:mb-8",
    titles: "min-w-0 space-y-1",
  },
});

/** Title for a tab's root screen, with an optional primary action. */
export function PageHeader({ title, subtitle, action }: { title: ReactNode; subtitle?: ReactNode; action?: ReactNode }) {
  const styles = pageHeader();
  return (
    <header className={styles.root()}>
      <div className={styles.titles()}>
        <Heading size="page">{title}</Heading>
        {subtitle && <Text>{subtitle}</Text>}
      </div>
      {action}
    </header>
  );
}

/** Back link for sub-screens (detail and form pages). */
export function BackHeader({ to, label, trailing }: { to: string; label: string; trailing?: ReactNode }) {
  return (
    <div className="mb-4 flex h-10 items-center justify-between gap-2 md:mb-6">
      <ButtonLink to={to} intent="ghost" size="sm" className="-ml-3 h-10 text-sm">
        <ChevronLeft />
        {label}
      </ButtonLink>
      {trailing}
    </div>
  );
}
