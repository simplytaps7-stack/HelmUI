// @ts-nocheck
import { lazy, Suspense, useEffect, useState } from "react";
import { BrowserWindowView, DesktopWindowView } from "./DesktopConsole";
import EducationApp from "./education/EducationApp";

const COPILOT_OFF = import.meta.env.VITE_DISABLE_COPILOT === "1";
const CopilotLayer = COPILOT_OFF ? null : lazy(() => import("./CopilotLayer"));
const runtimeUrl = (import.meta.env.VITE_COPILOT_RUNTIME_URL as string | undefined) || "/api/copilotkit";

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
  const view = typeof window !== "undefined" ? new URLSearchParams(window.location.search).get("view") : null;
  const desktopView = view === "desktop";
  const browserView = view === "browser";

  useEffect(() => {
    if (COPILOT_OFF || desktopView || browserView) return;
    let active = true;
    runtimeAvailable().then((ok) => { if (active) setCopilotEnabled(ok); });
    return () => { active = false; };
  }, [desktopView, browserView]);

  if (desktopView) return <DesktopWindowView />;
  if (browserView) return <BrowserWindowView />;

  return (
    <>
      <EducationApp />
      {copilotEnabled && CopilotLayer && (
        <Suspense fallback={null}>
          <CopilotLayer runtimeUrl={runtimeUrl} />
        </Suspense>
      )}
    </>
  );
}
