// @ts-nocheck
import { lazy, Suspense, useEffect, useState } from "react";
import { DesktopWindowView } from "./DesktopConsole";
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
      <EducationApp />
      {copilotEnabled && CopilotLayer && (
        <Suspense fallback={null}>
          <CopilotLayer runtimeUrl={runtimeUrl} />
        </Suspense>
      )}
    </>
  );
}
