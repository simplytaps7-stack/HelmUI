// @ts-nocheck
import { lazy, Suspense } from "react";
import AppShell from "./App";
import { DesktopWindowView } from "./DesktopConsole";

const FeedbackAdmin = lazy(() => import("./real-estate/FeedbackAdmin"));

export default function Root() {
  const q = typeof window !== "undefined" ? new URLSearchParams(window.location.search) : new URLSearchParams();
  if (q.get("view") === "desktop") return <DesktopWindowView />;
  if (q.has("feedback")) return <Suspense fallback={null}><FeedbackAdmin /></Suspense>; // owner's results page, key-protected
  return <AppShell />;
}
