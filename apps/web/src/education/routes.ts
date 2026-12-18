export type WorkspaceRole = "teacher" | "student";
export type PublicRoute =
  | { name: "landing" }
  | { name: "login"; role?: WorkspaceRole; selectRole?: boolean; next: string };
export type AppRoute = PublicRoute | { name: "workspace"; role: WorkspaceRole; section: string };

export function safeNext(raw: string | null | undefined): string {
  const v = (raw || "").trim();
  if (!v.startsWith("/")) return "/";
  if (v.startsWith("//")) return "/";
  if (v.includes("\\")) return "/";
  return v;
}

export function defaultSection(role: WorkspaceRole): string {
  return role === "teacher" ? "overview" : "overview";
}

export function workspacePath(role: WorkspaceRole, section?: string): string {
  const base = role === "teacher" ? "/teacher" : "/student";
  const s = (section || "overview").replace(/^\/+|\/+$/g, "");
  return s === "overview" ? base : `${base}/${s}`;
}

export function parseRoute(pathname: string, search = ""): AppRoute {
  const p = (pathname || "/").replace(/\/+$/, "") || "/";
  const q = new URLSearchParams(search || "");
  const next = safeNext(q.get("next"));
  if (p === "/" || p === "") return { name: "landing" };
  if (p === "/login") return { name: "login", selectRole: q.get("selectRole") === "1", next };
  if (p === "/login/teacher") return { name: "login", role: "teacher", next };
  if (p === "/login/student") return { name: "login", role: "student", next };
  const m = p.match(/^\/(teacher|student)(?:\/(.*))?$/);
  if (m) {
    const role = m[1] as WorkspaceRole;
    const section = (m[2] || "overview").replace(/\/+$/, "") || "overview";
    return { name: "workspace", role, section };
  }
  return { name: "landing" };
}
