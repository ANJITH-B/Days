import { redirect } from "react-router";

import type { Route } from "./+types/login";

/** Sign-in moved to the home page; keep old /login links (and their ?redirectTo) working. */
export function clientLoader({ request }: Route.ClientLoaderArgs) {
  throw redirect(`/${new URL(request.url).search}`);
}

export function HydrateFallback() {
  return null;
}
