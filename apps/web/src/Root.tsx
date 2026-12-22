// @ts-nocheck
import { lazy, Suspense, useEffect, useState } from "react";
import AppShell from "./App";
import { DesktopWindowView } from "./DesktopConsole";

// CopilotKit is large, so it is loaded only once we know the runtime is usable.
// Builds for static hosting (e.g. the Claude artifact preview) set VITE_DISABLE_COPILOT=1,
// which removes CopilotKit from the bundle entirely.
const COPILOT_OFF = import.meta.env.VITE_DISABLE_COPILOT === "1";
const CopilotLayer = COPILOT_OFF ? null : lazy(() => import("./CopilotLayer"));

const runtimeUrl = (import.meta.env.VITE_COPILOT_RUNTIME_URL as string | undefined) || "/api/copilotkit";

/**
 * The runtime is "available" only when its info call succeeds for the signed-in user.
 * 401 = not signed in, 503 = no AI key, 404/5xx = no runtime or API down: all keep CopilotKit off,
 * so it never shows an error banner.
 */
async function runtimeAvailable(): Promise<boolean> {
  try {
    const r = await fetch(runtimeUrl, { method: "POST", credentials: "include", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ method: "info" }) });
    return r.ok;
  } catch {
    return false;
  }
}

export default function Root() {
  const [copilotEnabled, setCopilotEnabled] = useState(false);
  const desktopView = typeof window !== "undefined" && new URLSearchParams(window.location.search).get("view") === "desktop";

  useEffect(() => {
    if (COPILOT_OFF || desktopView) return;
    let active = true;
    runtimeAvailable().then((ok) => { if (active) setCopilotEnabled(ok); });
    return () => { active = false; };
  }, [desktopView]);

  if (desktopView) return <DesktopWindowView />;

  return (
    <>
      <AppShell />
      {copilotEnabled && CopilotLayer && (
        <Suspense fallback={null}>
          <CopilotLayer runtimeUrl={runtimeUrl} />
        </Suspense>
      )}
    </>
  );
}
