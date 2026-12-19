import { useEffect, useRef, useState } from "react";

import { Text } from "~/components/ui/typography";
import { createNonce, loadGoogleIdentity } from "~/lib/auth/google.client";

/** Google's documented `button_auto_select` option is missing from @types/google.accounts. */
type IdConfiguration = google.accounts.id.IdConfiguration & { button_auto_select?: boolean };

interface GoogleSignInProps {
  clientId: string;
  /** Called with Google's ID token and the raw nonce it was issued for. */
  onCredential: (credential: string, nonce: string) => void;
  /**
   * True right after signing out. Stops One Tap from signing the user straight
   * back in until they choose an account themselves.
   */
  justSignedOut?: boolean;
}

/**
 * Renders the Sign In With Google button and shows One Tap on the same page.
 * Both share one `initialize` call, so they use the same callback and nonce.
 *
 * With `auto_select`, returning users who already approved this app are
 * signed in by One Tap without clicking anything.
 */
export function GoogleSignIn({ clientId, onCredential, justSignedOut = false }: GoogleSignInProps) {
  const buttonRef = useRef<HTMLDivElement>(null);
  const [error, setError] = useState<string | null>(null);

  // Keep the latest callback without restarting Google's flow on every render.
  const onCredentialRef = useRef(onCredential);
  onCredentialRef.current = onCredential;

  useEffect(() => {
    let active = true;
    let id: typeof google.accounts.id | undefined;

    (async () => {
      try {
        const [gsi, nonce] = await Promise.all([loadGoogleIdentity(), createNonce()]);
        if (!active || !buttonRef.current) return;
        id = gsi;

        const config: IdConfiguration = {
          client_id: clientId,
          callback: ({ credential }) => onCredentialRef.current(credential, nonce.raw),
          nonce: nonce.hashed,
          // One Tap's title: "Use … with Google" rather than "Sign in to …", as it also signs people up.
          context: "use",
          ux_mode: "popup",
          itp_support: true,
          // One Tap: show through the browser's FedCM prompt and sign returning users in automatically.
          use_fedcm_for_prompt: true,
          auto_select: true,
          // Button: FedCM lets Google show the personalised "Sign in as …" button (with the account
          // dropdown) even when third-party cookies are blocked, and lets a returning user's click
          // skip the account chooser. Off by default.
          use_fedcm_for_button: true,
          button_auto_select: true,
        };
        gsi.initialize(config);

        if (justSignedOut) gsi.disableAutoSelect();

        // The personalised button needs type "standard", size "large", and a width of at least 200px.
        gsi.renderButton(buttonRef.current, {
          type: "standard",
          theme: "outline",
          size: "large",
          // One page handles both sign-in and sign-up, so use the neutral wording.
          text: "continue_with",
          shape: "rectangular",
          logo_alignment: "left",
          // Google caps the button at 400px.
          width: Math.max(200, Math.min(400, buttonRef.current.offsetWidth)),
        });

        gsi.prompt();
      } catch (e) {
        if (active) setError(e instanceof Error ? e.message : "Google sign-in is unavailable.");
      }
    })();

    return () => {
      active = false;
      id?.cancel(); // close One Tap if the user leaves the page
    };
  }, [clientId, justSignedOut]);

  return (
    <div className="space-y-3">
      {/*
        Google draws its own button into this box: the plain "Continue with Google" button, or
        the personalised "Sign in as …" one with an account switcher for returning users.
        min-h reserves space so nothing jumps; min (not fixed) so the taller variant isn't clipped.
      */}
      <div ref={buttonRef} className="flex min-h-20 w-full justify-center " />
      {error && (
        <Text tone="danger" role="alert">
          {error}
        </Text>
      )}
    </div>
  );
}
