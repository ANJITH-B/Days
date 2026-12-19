import { createContext } from "react-router";

import type { AuthUser } from "~/lib/models";

/**
 * The signed-in user, set by the app shell's client middleware. Any
 * clientLoader or clientAction inside the shell can read it with
 * `context.get(userContext)`.
 */
export const userContext = createContext<AuthUser>();
