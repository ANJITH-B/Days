import { Outlet, useLocation } from "react-router";

import type { Route } from "./+types/app-shell";

import { ErrorView } from "~/components/layout/error-view";
import { TabBar } from "~/components/layout/tab-bar";
import { tv } from "~/lib/tv";

const TAB_ROOTS = ["/today", "/routines"];

export const shell = tv({
  slots: {
    root: "min-h-dvh bg-background lg:bg-app",
    header: "sticky top-0 z-20 hidden border-b border-border-subtle bg-background/90 backdrop-blur md:block lg:border-transparent lg:bg-app/90",
    headerInner: "mx-auto flex h-16 max-w-2xl items-center justify-between px-6 lg:px-0",
    brand: "text-base font-semibold tracking-tight text-text-primary",
    // Mobile-first column; a little wider on md; a centered panel on lg.
    main: [
      "mx-auto w-full max-w-xl px-4 pt-4 pb-10",
      "md:max-w-2xl md:px-6 md:pt-8 md:pb-16",
      "lg:my-8 lg:rounded-card lg:bg-surface lg:px-10 lg:py-10 lg:shadow-card",
    ],
  },
  variants: {
    withBottomBar: {
      // Leave room for the fixed tab bar on phones.
      true: { main: "pb-28" },
    },
  },
});

export default function AppShell() {
  return (
    <Frame>
      <Outlet />
    </Frame>
  );
}

/** Errors render inside the shell so the tabs stay usable. */
export function ErrorBoundary({ error }: Route.ErrorBoundaryProps) {
  return (
    <Frame>
      <ErrorView error={error} />
    </Frame>
  );
}

function Frame({ children }: { children: React.ReactNode }) {
  const { pathname } = useLocation();
  const isTabRoot = TAB_ROOTS.includes(pathname);
  const styles = shell({ withBottomBar: isTabRoot });

  return (
    <div className={styles.root()}>
      <header className={styles.header()}>
        <div className={styles.headerInner()}>
          <span className={styles.brand()}>Days</span>
          <TabBar placement="top" />
        </div>
      </header>
      <main className={styles.main()}>{children}</main>
      {isTabRoot && <TabBar placement="bottom" />}
    </div>
  );
}
