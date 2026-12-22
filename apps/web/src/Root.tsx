// @ts-nocheck
import AppShell from "./App";
import { DesktopWindowView } from "./DesktopConsole";

export default function Root() {
  const desktopView = new URLSearchParams(window.location.search).get("view") === "desktop";
  return desktopView ? <DesktopWindowView /> : <AppShell />;
}
