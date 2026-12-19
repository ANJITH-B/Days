/// <reference types="msw/vite/client" />

/**
 * Starts MSW in development when VITE_USE_MOCKS=true, so the app runs without
 * the Go API. It intercepts the browser's requests to the API. The DEV guard
 * lets production builds drop MSW and its worker entirely.
 */
export async function enableMocking() {
  if (import.meta.env.DEV && import.meta.env.VITE_USE_MOCKS === "true") {
    const { network } = await import("virtual:msw");
    const { handlers } = await import("./handlers");

    network.configure({ handlers, onUnhandledFrame: "bypass" });
    await network.enable();
  }
}
