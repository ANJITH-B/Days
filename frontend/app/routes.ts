import { type RouteConfig, index, layout, route } from "@react-router/dev/routes";

export default [
  // Public. The home page is pre-rendered at build time; see react-router.config.ts.
  index("routes/home.tsx"),
  route("login", "routes/auth/login.tsx"),
  route("auth/sign-out", "routes/auth/sign-out.ts"),

  // Signed-in only, rendered in the browser: the app shell sends everyone else to the home page.
  layout("routes/app-shell.tsx", [
    route("today", "routes/today.tsx"),
    route("routines", "routes/routines.tsx"),
    route("routines/new", "routes/routine-new.tsx"),
    route("routines/templates", "routes/routine-templates.tsx"),
    route("routines/:routineId", "routes/routine-detail.tsx"),
    route("routines/:routineId/actions/new", "routes/action-new.tsx"),
    route("routines/:routineId/actions/:actionId", "routes/action-detail.tsx"),
  ]),
] satisfies RouteConfig;
