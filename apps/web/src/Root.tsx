// @ts-nocheck
import { Suspense } from "react";
import { lazyRetry } from "./AppErrors";
import AppShell from "./App";
import { DesktopWindowView } from "./DesktopConsole";

const FeedbackAdmin = lazyRetry(() => import("./real-estate/FeedbackAdmin"));

const Testimonials = lazyRetry(() => import("./Testimonials"));

export default function Root() {
  const q = typeof window !== "undefined" ? new URLSearchParams(window.location.search) : new URLSearchParams();
  if (q.get("view") === "desktop") return <DesktopWindowView />;
  if (q.has("testimonials")) return <Suspense fallback={null}><Testimonials /></Suspense>; // public page, names and words only
  if (q.has("feedback")) return <Suspense fallback={null}><FeedbackAdmin /></Suspense>; // owner's results page, key-protected
  return <AppShell />;
}
