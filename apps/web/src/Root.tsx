// @ts-nocheck
import AppShell from "./App";
import { DesktopWindowView } from "./DesktopConsole";

export default function Root() {
  const desktopView = typeof window !== "undefined" && new URLSearchParams(window.location.search).get("view") === "desktop";
  return desktopView ? <DesktopWindowView /> : <AppShell />;
}
