/// <reference types="msw/vite/client" />

/**
 * Starts MSW in development. Runs in both runtimes: the dev server (requests
 * from loaders/actions) and the browser (requests from client code).
 * The DEV guard lets production builds drop MSW and its worker entirely.
 */
export async function enableMocking() {
  if (import.meta.env.DEV) {
    const { network } = await import("virtual:msw");
    const { handlers } = await import("./handlers");

    network.configure({ handlers, onUnhandledFrame: "bypass" });
    await network.enable();
  }
}
