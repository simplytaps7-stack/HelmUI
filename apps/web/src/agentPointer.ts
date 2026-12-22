import { animate } from "motion";
import type { Section } from "./types";

// P1: the AI drives the Helm app with a visible pointer. Steps come from the chat tool `control_app`.
export type PointerStep = { action: "open" | "click" | "type" | "scroll" | "point"; target?: string; text?: string };
export type PointerSettings = { enabled: boolean; speed: "slow" | "normal" | "fast" };
type RunOpts = { navigate: (s: Section) => void; notify: (m: string) => void };

const KEY = "helm.pointer";
export function getPointerSettings(): PointerSettings {
  try { return { enabled: true, speed: "normal", ...JSON.parse(localStorage.getItem(KEY) || "{}") }; } catch { return { enabled: true, speed: "normal" }; }
}
export function setPointerSettings(s: PointerSettings) { localStorage.setItem(KEY, JSON.stringify(s)); }

// The pointer never presses decisions that belong to the user (same list the API enforces).
export const BLOCKED = /\b(approve|deny|reject|send|delete|remove|pay|purchase|confirm|sign ?out|log ?out|disconnect|revoke)\b/i;

const SCREENS: Record<string, Section> = {
  chat: "chat", activity: "activity", workflow: "workflow", workflows: "workflow", playbooks: "workflow", apps: "apps", settings: "apps", mail: "mail", email: "mail", inbox: "mail",
  calendar: "calendar", files: "files", documents: "files", computer: "computer", desktop: "computer", browser: "computer", goals: "goals", ideas: "ideas", tasks: "tasks",
  overview: "biz-overview", home: "biz-overview", "business overview": "biz-overview", "business areas": "biz-areas", "ai workflows": "biz-workflows", operations: "biz-operations", clients: "biz-clients", customers: "biz-clients", leads: "biz-clients", sales: "biz-sales", finance: "biz-finance", invoices: "biz-finance", "business documents": "biz-documents", team: "biz-team", meetings: "biz-meetings", reports: "biz-reports",
  memory: "memory", connections: "connections", connectors: "connections", today: "today", library: "library", onesphere: "onesphere",
};
export const screenFor = (name = "") => SCREENS[name.trim().toLowerCase().replace(/\s+/g, " ").replace(/ screen$/, "")];

let cursor: HTMLDivElement | null = null;
let running: { cancelled: boolean } | null = null;
const coarse = () => typeof matchMedia === "function" && matchMedia("(pointer: coarse)").matches;
const reduced = () => typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;

function ensureCursor() {
  if (cursor && document.body.contains(cursor)) return cursor;
  cursor = document.createElement("div");
  cursor.className = `agent-pointer${coarse() ? " touch" : ""}`;
  cursor.setAttribute("aria-hidden", "true");
  cursor.innerHTML = coarse()
    ? `<span class="agent-pointer-dot"></span><span class="agent-pointer-label">Helm</span>`
    : `<svg width="22" height="22" viewBox="0 0 24 24"><path d="M4 2l15 9-6.5 1.5L9 19z" fill="var(--accent,#1f6f5c)" stroke="#fff" stroke-width="1.5" stroke-linejoin="round"/></svg><span class="agent-pointer-label">Helm</span>`;
  cursor.style.transform = `translate(${innerWidth / 2}px, ${innerHeight / 2}px)`;
  document.body.appendChild(cursor);
  return cursor;
}

const visible = (el: Element) => { const r = (el as HTMLElement).getBoundingClientRect(); const cs = getComputedStyle(el); return r.width > 0 && r.height > 0 && cs.visibility !== "hidden" && cs.display !== "none"; };
const labelOf = (el: Element) => [el.getAttribute("aria-label"), (el as HTMLInputElement).placeholder, el.getAttribute("title"), el.getAttribute("name"), (el.textContent || "").trim()].filter(Boolean).join(" ").replace(/\s+/g, " ").trim();

/** Best visible element whose label matches `target` (exact > starts with > contains). */
export function findTarget(target: string, kind: "click" | "type"): HTMLElement | null {
  const want = target.trim().toLowerCase(); if (!want) return null;
  const sel = kind === "type" ? "input:not([type=hidden]), textarea, select, [contenteditable=true]" : "button, a[href], [role=button], [role=tab], [role=menuitem], [role=link], [role=option], summary, input[type=checkbox], input[type=radio], .nav-item";
  let best: HTMLElement | null = null, score = 0;
  for (const el of Array.from(document.querySelectorAll<HTMLElement>(sel))) {
    if (el.closest(".agent-pointer") || !visible(el)) continue;
    let text = labelOf(el).toLowerCase();
    if (kind === "type") { const id = el.id && document.querySelector(`label[for="${CSS.escape(el.id)}"]`); const wrap = el.closest("label, .field"); text += " " + ((id?.textContent || "") + " " + (wrap?.querySelector("label")?.textContent || wrap?.textContent || "")).toLowerCase(); }
    const s = text === want || el.getAttribute("aria-label")?.toLowerCase() === want ? 3 : text.startsWith(want) ? 2 : text.includes(want) ? 1 : 0;
    if (s > score) { best = el; score = s; }
  }
  return best;
}

export function blockedReason(el: HTMLElement | null, target = "") {
  if (BLOCKED.test(target)) return `"${target}" is a decision you make yourself`;
  if (!el) return null;
  if (el.closest(".review-card, [data-approval]")) return "approval cards are only pressed by you";
  if (BLOCKED.test(labelOf(el))) return `"${labelOf(el).slice(0, 40)}" is a decision you make yourself`;
  return null;
}

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function moveTo(el: HTMLElement, ms: number) {
  el.scrollIntoView({ block: "nearest", inline: "nearest", behavior: reduced() ? "auto" : "smooth" });
  await wait(reduced() ? 0 : 150);
  const r = el.getBoundingClientRect(); const c = ensureCursor();
  const x = r.left + Math.min(r.width / 2, 40), y = r.top + r.height / 2;
  if (reduced() || ms === 0) { c.style.transform = `translate(${x}px, ${y}px)`; return; }
  await animate(c, { transform: `translate(${x}px, ${y}px)` }, { duration: ms / 1000, ease: [0.22, 1, 0.36, 1] });
}

async function ripple() {
  const c = ensureCursor(); if (reduced()) return;
  const dot = document.createElement("span"); dot.className = "agent-pointer-ripple"; c.appendChild(dot);
  await animate(dot, { scale: [0.2, 1.6], opacity: [0.6, 0] }, { duration: 0.45 }); dot.remove();
}

function setValue(el: HTMLElement, text: string) {
  if ((el as HTMLElement).isContentEditable) { el.textContent = text; el.dispatchEvent(new InputEvent("input", { bubbles: true })); return; }
  const proto = el instanceof HTMLTextAreaElement ? HTMLTextAreaElement.prototype : el instanceof HTMLSelectElement ? HTMLSelectElement.prototype : HTMLInputElement.prototype;
  Object.getOwnPropertyDescriptor(proto, "value")?.set?.call(el, text); // React tracks the native setter
  el.dispatchEvent(new Event("input", { bubbles: true })); el.dispatchEvent(new Event("change", { bubbles: true }));
}

/** Carries the steps out in this tab. Stops at the first blocked or missing target. Esc cancels. */
export async function runPointer(steps: PointerStep[], o: RunOpts): Promise<{ done: number; stopped?: string }> {
  if (running) running.cancelled = true;
  const me = { cancelled: false }; running = me;
  const settings = getPointerSettings();
  const ms = !settings.enabled ? 0 : settings.speed === "slow" ? 1100 : settings.speed === "fast" ? 350 : 650;
  const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") me.cancelled = true; };
  addEventListener("keydown", onKey);
  let done = 0, stopped: string | undefined;
  try {
    if (settings.enabled) ensureCursor().classList.add("active");
    for (const s of steps.slice(0, 10)) {
      if (me.cancelled) { stopped = "cancelled"; break; }
      const target = String(s.target || "");
      if (s.action === "open") {
        const sec = screenFor(target); if (!sec) { stopped = `no screen called "${target}"`; break; }
        const nav = findTarget(target, "click"); if (nav && settings.enabled) { await moveTo(nav, ms); await ripple(); }
        o.navigate(sec); await wait(400);
      } else if (s.action === "scroll") {
        const down = !/up|top/i.test(target); const box = document.querySelector<HTMLElement>(".chat-log, main, .content, .screen") || document.scrollingElement as HTMLElement;
        box.scrollBy({ top: (down ? 1 : -1) * innerHeight * 0.6, behavior: reduced() ? "auto" : "smooth" }); await wait(500);
      } else {
        const el = findTarget(target, s.action === "type" ? "type" : "click");
        const why = blockedReason(el, target); if (why) { stopped = `stopped: ${why}`; break; }
        if (!el) { stopped = `could not find "${target}"`; break; }
        if (settings.enabled) await moveTo(el, ms);
        if (s.action === "click") { if (settings.enabled) await ripple(); el.click(); await wait(350); }
        else if (s.action === "type") { el.focus(); setValue(el, String(s.text ?? "")); await wait(200); }
        else if (s.action === "point" && settings.enabled) { await ripple(); await ripple(); }
      }
      done++;
    }
  } finally {
    removeEventListener("keydown", onKey);
    if (running === me) running = null;
    if (cursor && settings.enabled) { const c = cursor; setTimeout(() => { if (!running) c.classList.remove("active"); }, 1200); }
  }
  o.notify(stopped ? `AI pointer ${stopped}${done ? ` (after ${done} step${done === 1 ? "" : "s"})` : ""}` : `AI pointer: done ${done} step${done === 1 ? "" : "s"}`);
  return { done, stopped };
}
