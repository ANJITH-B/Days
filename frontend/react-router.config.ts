import type { Config } from "@react-router/dev/config";

export default {
  // The app renders in the browser: data comes straight from the Go API, and
  // the build is static files (index.html plus a SPA fallback for every other path).
  ssr: false,
  // The home page (sign-in, and later the app's introduction) is rendered to
  // HTML at build time, so it shows real content before any JavaScript runs.
  prerender: ["/"],
} satisfies Config;
