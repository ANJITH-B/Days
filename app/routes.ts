import { type RouteConfig, index, layout, route } from "@react-router/dev/routes";

export default [
  layout("routes/app-shell.tsx", [
    index("routes/home.tsx"),
    route("today", "routes/today.tsx"),
    route("routines", "routes/routines.tsx"),
    route("routines/new", "routes/routine-new.tsx"),
    route("routines/:routineId", "routes/routine-detail.tsx"),
    route("routines/:routineId/actions/new", "routes/action-new.tsx"),
    route("routines/:routineId/actions/:actionId", "routes/action-detail.tsx"),
  ]),
] satisfies RouteConfig;
