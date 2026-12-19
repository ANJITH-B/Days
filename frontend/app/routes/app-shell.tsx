import { Outlet, redirect, useLocation, useNavigation, useRouteLoaderData } from "react-router";

import type { Route } from "./+types/app-shell";

import { AccountMenu } from "~/components/auth/account-menu";
import { ErrorView } from "~/components/layout/error-view";
import { RouteSkeleton, useDelayedFlag } from "~/components/layout/route-skeletons";
import { TabBar } from "~/components/layout/tab-bar";
import { userContext } from "~/lib/auth/context";
import { currentSession, signInHref, toAuthUser } from "~/lib/auth/session";
import type { AuthUser } from "~/lib/models";
import { tv } from "~/lib/tv";

/**
 * Every screen inside the shell requires a signed-in user. Runs before any
 * clientLoader, so no screen asks the API for data while signed out.
 */
export const clientMiddleware: Route.ClientMiddlewareFunction[] = [
  async ({ request, context }) => {
    const session = await currentSession();
    if (!session) {
      const { pathname, search } = new URL(request.url);
      throw redirect(signInHref(pathname + search));
    }
    context.set(userContext, toAuthUser(session.user));
  },
];

export function clientLoader({ context }: Route.ClientLoaderArgs) {
  return { user: context.get(userContext) };
}

/** First load of any app screen: its skeleton, inside the shell, until the data arrives. */
export function HydrateFallback() {
  const { pathname } = useLocation();
  return (
    <Frame>
      <RouteSkeleton pathname={pathname} />
    </Frame>
  );
}

const TAB_ROOTS = ["/today", "/routines"];

export const shell = tv({
  slots: {
    root: "min-h-dvh bg-background lg:bg-app",
    // Shown on phones too, so the account menu is always reachable; tabs move to the bottom bar there.
    header: "sticky top-0 z-20 border-b border-border-subtle bg-background/90 backdrop-blur lg:border-transparent lg:bg-app/90",
    headerInner: "mx-auto flex h-14 max-w-xl items-center justify-between gap-4 px-4 md:h-16 md:max-w-2xl md:px-6 lg:px-0",
    headerEnd: "flex items-center gap-4",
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

export default function AppShell({ loaderData }: Route.ComponentProps) {
  const { pathname } = useLocation();
  const navigation = useNavigation();
  // Opening another screen: show its skeleton until its data arrives. Changes
  // within the same screen (saving, switching days) are left to the screen.
  const target = navigation.state === "loading" ? navigation.location.pathname : null;
  const showSkeleton = useDelayedFlag(target !== null && target !== pathname);
  const skeleton = showSkeleton && target ? <RouteSkeleton pathname={target} /> : null;

  return (
    <Frame user={loaderData.user}>
      {skeleton}
      {/* Hidden, not unmounted: pending autosaves and in-flight edits on the old screen still finish. */}
      <div hidden={skeleton !== null} className={skeleton ? "hidden" : "contents"}>
        <Outlet />
      </div>
    </Frame>
  );
}

/** Errors render inside the shell so the tabs stay usable. */
export function ErrorBoundary({ error }: Route.ErrorBoundaryProps) {
  // Missing if the shell's own loader is what failed.
  const user = useRouteLoaderData<typeof clientLoader>("routes/app-shell")?.user;
  return (
    <Frame user={user}>
      <ErrorView error={error} />
    </Frame>
  );
}

function Frame({ user, children }: { user?: AuthUser; children: React.ReactNode }) {
  const { pathname } = useLocation();
  const isTabRoot = TAB_ROOTS.includes(pathname);
  const styles = shell({ withBottomBar: isTabRoot });

  return (
    <div className={styles.root()}>
      <header className={styles.header()}>
        <div className={styles.headerInner()}>
          <span className={styles.brand()}>Days</span>
          <div className={styles.headerEnd()}>
            <TabBar placement="top" />
            {user && <AccountMenu user={user} />}
          </div>
        </div>
      </header>
      <main className={styles.main()}>{children}</main>
      {isTabRoot && <TabBar placement="bottom" />}
    </div>
  );
}
