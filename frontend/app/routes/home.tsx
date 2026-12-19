import { useEffect, useState } from "react";
import { useNavigate, useSearchParams } from "react-router";

import { GoogleSignIn } from "~/components/auth/google-sign-in";
import { Heading, Text } from "~/components/ui/typography";
import { api } from "~/lib/api";
import { safeRedirect } from "~/lib/auth/redirect";
import { currentSession } from "~/lib/auth/session";
import { queryClient } from "~/lib/queries";
import { supabase } from "~/lib/supabase";
import type { Route } from "./+types/home";

export const meta: Route.MetaFunction = () => [
  { title: "Days — routines for every day" },
  { name: "description", content: "Organise habits into routines and work through your day." },
];

const GOOGLE_CLIENT_ID = import.meta.env.VITE_GOOGLE_CLIENT_ID;

/**
 * The public home page: sign-in now, the app's introduction later. It's
 * pre-rendered at build time, so anything that depends on the visitor (their
 * session, the URL's query) happens in effects and handlers, after load.
 */
export default function Home() {
  const [params] = useSearchParams();
  const redirectTo = safeRedirect(params.get("redirectTo"));
  const justSignedOut = params.has("signed_out");
  const navigate = useNavigate();
  const [status, setStatus] = useState<"idle" | "signing-in">("idle");
  const [error, setError] = useState<string | null>(null);

  // Already signed in: go straight to the app.
  useEffect(() => {
    let active = true;
    currentSession().then((session) => {
      if (active && session) navigate(redirectTo, { replace: true });
    });
    return () => {
      active = false;
    };
  }, [navigate, redirectTo]);

  /** Exchanges the Google ID token from the button or One Tap for a Supabase session. */
  async function signIn(credential: string, nonce: string) {
    setStatus("signing-in");
    setError(null);
    const { error } = await supabase().auth.signInWithIdToken({ provider: "google", token: credential, nonce });
    if (error) {
      console.error("Google sign-in failed:", error.message);
      setError("Couldn't sign you in with Google. Please try again.");
      setStatus("idle");
      return;
    }

    // Nothing cached may belong to whoever was signed in before.
    queryClient.clear();
    // Days are counted in the user's timezone, so keep it in step with the device they sign in on.
    // Not worth failing sign-in over: the API falls back to the last saved timezone (UTC at first).
    await api
      .updateProfile({ timezone: Intl.DateTimeFormat().resolvedOptions().timeZone })
      .catch((e) => console.error("Couldn't save timezone:", e instanceof Error ? e.message : e));
    navigate(redirectTo, { replace: true });
  }

  return (
    <main className="grid min-h-dvh place-items-center bg-app px-4 py-12">
      <section className="h-fit w-full max-w-sm rounded-card bg-surface p-8 shadow-card">
        <p className="text-base font-semibold tracking-tight text-text-primary">Days</p>

        <div className="mt-6 space-y-2">
          <Heading size="section" as="h1">
            Welcome
          </Heading>
          <Text>Organise habits into routines and work through your day.</Text>
        </div>

        <div className="mt-6" aria-busy={status === "signing-in"}>
          {GOOGLE_CLIENT_ID ? (
            <GoogleSignIn clientId={GOOGLE_CLIENT_ID} justSignedOut={justSignedOut} onCredential={signIn} />
          ) : (
            <Text tone="danger">Set VITE_GOOGLE_CLIENT_ID in .env to enable sign-in.</Text>
          )}
        </div>

        <div className="mt-4 min-h-5" aria-live="polite">
          {status === "signing-in" ? (
            <Text tone="muted">Signing you in…</Text>
          ) : error ? (
            <Text tone="danger">{error}</Text>
          ) : null}
        </div>
      </section>
    </main>
  );
}
