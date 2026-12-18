import { useEffect, useState } from "react";
import { parseRoute, type AppRoute, safeNext } from "./routes";

export function useAppRoute() {
  const [route, setRoute] = useState(() => parseRoute(window.location.pathname, window.location.search) as AppRoute);
  useEffect(() => {
    const onPop = () => setRoute(parseRoute(window.location.pathname, window.location.search) as AppRoute);
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);
  const navigate = (to: string, replace = false) => {
    const next = safeNext(to);
    if (replace) window.history.replaceState({}, "", next);
    else window.history.pushState({}, "", next);
    setRoute(parseRoute(window.location.pathname, window.location.search) as AppRoute);
  };
  return { route, navigate };
}
