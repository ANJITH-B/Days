const DEFAULT_REDIRECT = "/today";

/**
 * Returns `to` only if it's a path on this site, so a crafted
 * `?redirectTo=https://evil.example` link can't send users elsewhere after sign-in.
 */
export function safeRedirect(to: FormDataEntryValue | string | null | undefined): string {
  if (typeof to !== "string" || !to.startsWith("/") || to.startsWith("//") || to.startsWith("/\\")) {
    return DEFAULT_REDIRECT;
  }
  return to;
}
