import { CalendarCheck, Layers } from "lucide-react";
import { NavLink } from "react-router";

import { focusRing, tv } from "~/lib/tv";
import { prefetchHandlers } from "~/lib/queries";

const TABS = [
  { to: "/today", label: "Daily Actions", icon: CalendarCheck },
  { to: "/routines", label: "Routines", icon: Layers },
];

export const tabBar = tv({
  slots: {
    root: "",
    list: "",
    link: ["flex items-center font-medium transition-colors duration-150 motion-reduce:transition-none", focusRing],
    icon: "shrink-0",
  },
  variants: {
    placement: {
      // Fixed to the bottom of the screen on phones.
      bottom: {
        root: "fixed inset-x-0 bottom-0 z-20 border-t border-border bg-surface/95 pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden",
        list: "mx-auto grid max-w-xl grid-cols-2",
        link: "h-16 flex-col justify-center gap-1 text-xs text-text-muted aria-[current=page]:text-text-primary",
        icon: "size-6",
      },
      // Inline in the header from md up.
      top: {
        root: "hidden md:block",
        list: "flex gap-1 rounded-md bg-surface-muted p-1",
        link: "h-9 gap-2 rounded-sm px-3 text-sm text-text-secondary hover:text-text-primary aria-[current=page]:bg-surface aria-[current=page]:text-text-primary aria-[current=page]:shadow-card",
        icon: "size-4",
      },
    },
  },
});

export function TabBar({ placement }: { placement: "bottom" | "top" }) {
  const styles = tabBar({ placement });
  return (
    <nav aria-label="Primary" className={styles.root()}>
      <ul className={styles.list()}>
        {TABS.map(({ to, label, icon: Icon }) => (
          <li key={to}>
            <NavLink to={to} prefetch="intent" {...prefetchHandlers(to)} className={styles.link()}>
              {({ isActive }) => (
                <>
                  <Icon className={styles.icon()} strokeWidth={isActive ? 2.25 : 1.75} aria-hidden />
                  {label}
                </>
              )}
            </NavLink>
          </li>
        ))}
      </ul>
    </nav>
  );
}
