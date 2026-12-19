/// <reference types="google.accounts" />

/* Browser-only helpers for Google Identity Services (the Sign In With Google button and One Tap). */

const SCRIPT_SRC = "https://accounts.google.com/gsi/client";

let loading: Promise<typeof google.accounts.id> | undefined;

/** Loads Google's script once per page and resolves with its `google.accounts.id` API. */
export function loadGoogleIdentity(): Promise<typeof google.accounts.id> {
  loading ??= new Promise((resolve, reject) => {
    if (window.google?.accounts?.id) return resolve(window.google.accounts.id);

    const script = document.createElement("script");
    script.src = SCRIPT_SRC;
    script.async = true;
    script.onload = () => resolve(window.google.accounts.id);
    script.onerror = () => {
      loading = undefined; // let a later mount try again
      script.remove();
      reject(new Error("Couldn't load Google sign-in. Check your connection and reload."));
    };
    document.head.append(script);
  });
  return loading;
}

/**
 * A one-time value that ties Google's ID token to this sign-in attempt, so a
 * stolen token can't be replayed. Google gets the SHA-256 hash and puts it in
 * the token; Supabase gets the raw value and checks that it hashes to the
 * token's nonce.
 */
export async function createNonce(): Promise<{ raw: string; hashed: string }> {
  const raw = btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(32))));
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(raw));
  const hashed = Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
  return { raw, hashed };
}
