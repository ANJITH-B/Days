import { Form } from "react-router";

import { Button } from "~/components/ui/button";
import type { AuthUser } from "~/lib/models";
import { tv } from "~/lib/tv";

export const accountMenu = tv({
  slots: {
    root: "flex items-center gap-2",
    avatar: "size-8 shrink-0 rounded-full bg-surface-muted object-cover",
    initial: "grid size-8 shrink-0 place-items-center rounded-full bg-surface-muted text-xs font-medium text-text-secondary",
  },
});

/** The signed-in user's avatar with a sign-out button. */
export function AccountMenu({ user }: { user: AuthUser }) {
  const styles = accountMenu();

  return (
    <div className={styles.root()}>
      {user.avatar_url ? (
        // Google avatar URLs can refuse requests that send a Referer.
        <img src={user.avatar_url} alt="" title={user.email} referrerPolicy="no-referrer" className={styles.avatar()} />
      ) : (
        <span aria-hidden title={user.email} className={styles.initial()}>
          {user.name.charAt(0).toUpperCase()}
        </span>
      )}
      <span className="sr-only">Signed in as {user.name}</span>
      <Form method="post" action="/auth/sign-out">
        <Button type="submit" intent="ghost" size="sm">
          Sign out
        </Button>
      </Form>
    </div>
  );
}
