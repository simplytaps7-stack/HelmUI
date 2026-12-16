// @ts-nocheck
import { lazy, Suspense, useEffect, useState } from "react";
import AppShell from "./App";
import { DesktopWindowView } from "./DesktopConsole";
import AuditApp from "./audit/AuditApp";

// Audit Associate design is the default UI. Revert: open with ?ui=classic (sticky), back with ?ui=audit,
// or build with VITE_UI=classic to make the classic shell the default.
function useClassicUi() {
  if (typeof window === "undefined") return false;
  const q = new URLSearchParams(window.location.search).get("ui");
  // localStorage can throw in sandboxed frames (e.g. hosted previews).
  let stored: string | null = null;
  try { if (q === "classic" || q === "audit") localStorage.setItem("helm:ui", q); stored = localStorage.getItem("helm:ui"); } catch {}
  const pick = stored || (import.meta.env.VITE_UI as string | undefined) || "audit";
  return pick === "classic";
}

// CopilotKit is large, so it is loaded only once we know the runtime is usable.
// Builds for static hosting (e.g. the Claude artifact preview) set VITE_DISABLE_COPILOT=1,
// which removes CopilotKit from the bundle entirely.
const COPILOT_OFF = import.meta.env.VITE_DISABLE_COPILOT === "1";
const CopilotLayer = COPILOT_OFF ? null : lazy(() => import("./CopilotLayer"));

const runtimeUrl = (import.meta.env.VITE_COPILOT_RUNTIME_URL as string | undefined) || "/api/copilotkit";

/**
 * The runtime is "available" only when it answers without a server error.
 * 404 = no runtime, 503 = runtime up but OPENAI_API_KEY missing, 5xx = proxy/API down.
 * Previously anything except 404 enabled CopilotKit, which showed a blocking
 * error banner whenever the API key was missing.
 */
async function runtimeAvailable(): Promise<boolean> {
  try {
    const r = await fetch(runtimeUrl, { method: "GET" });
    return r.status !== 404 && r.status < 500;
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

  const classic = useClassicUi();
  if (desktopView) return <DesktopWindowView />;

  return (
    <>
      {classic ? <AppShell /> : <AuditApp />}
      {copilotEnabled && CopilotLayer && (
        <Suspense fallback={null}>
          <CopilotLayer runtimeUrl={runtimeUrl} />
        </Suspense>
      )}
    </>
  );
}
