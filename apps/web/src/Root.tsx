// @ts-nocheck
import { lazy, Suspense } from "react";
import AppShell from "./App";
import { DesktopWindowView } from "./DesktopConsole";

const FeedbackAdmin = lazy(() => import("./volunteer/FeedbackAdmin"));

const Verify = lazy(() => import("./volunteer/Verify"));

export default function Root() {
  const q = typeof window !== "undefined" ? new URLSearchParams(window.location.search) : new URLSearchParams();
  if (q.get("view") === "desktop") return <DesktopWindowView />;
  if (q.has("feedback")) return <Suspense fallback={null}><FeedbackAdmin /></Suspense>; // owner's results page, key-protected
  if (q.has("verify")) return <Suspense fallback={null}><Verify /></Suspense>; // platform reviewer, key-protected
  return <AppShell />;
}
