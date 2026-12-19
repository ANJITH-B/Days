import type { Session, User } from "@supabase/supabase-js";

import type { AuthUser } from "~/lib/models";
import { supabase } from "~/lib/supabase";

/**
 * The current session, refreshed first if its access token has expired, or
 * null when signed out. The Go API verifies the token on every request, so
 * the browser doesn't need to.
 */
export async function currentSession(): Promise<Session | null> {
  const { data } = await supabase().auth.getSession();
  return data.session;
}

/** The signed-in person, from their Supabase user (filled from their Google profile). */
export function toAuthUser(user: User): AuthUser {
  const meta = user.user_metadata ?? {};
  const email = user.email ?? "";
  return {
    id: user.id,
    email,
    name: meta.full_name ?? meta.name ?? email,
    avatar_url: meta.avatar_url ?? meta.picture ?? null,
  };
}

/** The home page, which signs people in, remembering where they were headed. */
export function signInHref(pathAndSearch: string): string {
  return `/?redirectTo=${encodeURIComponent(pathAndSearch)}`;
}
