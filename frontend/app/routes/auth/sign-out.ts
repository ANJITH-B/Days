import { redirect } from "react-router";

import { queryClient } from "~/lib/queries";
import { supabase } from "~/lib/supabase";
import type { Route } from "./+types/sign-out";

/**
 * Ends the session on this device and forgets its cached data. The
 * `signed_out` flag tells the home page to turn off One Tap's automatic
 * sign-in, which would otherwise sign the user straight back in.
 */
export async function clientAction(_: Route.ClientActionArgs) {
  await supabase().auth.signOut({ scope: "local" });
  queryClient.clear();
  throw redirect("/?signed_out=1");
}

/** Signing out changes state, so it only happens on POST. Visiting the URL just goes home. */
export function clientLoader() {
  throw redirect("/");
}
