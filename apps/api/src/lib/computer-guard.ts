import { kdeControl } from "./kde-control.js";

// Final actions on the agent's computer pause for approval. Keep in sync with apps/browser-worker/src/index.ts.
export const RISKY_LABEL = /\b(submit|pay|payment|purchase|buy|place order|checkout|confirm|approve|authori[sz]e|transfer|file (?:return|now)|e-?verify|send|delete|remove|sign ?out|log ?out)\b/i;

const TERMINAL_WINDOW = /konsole|terminal|xterm|yakuake|alacritty|kitty|tilix|terminator|guake|urxvt|qterminal|lxterminal/i;

/** The KDE active window when it is a terminal, else null. Fails closed: if the window can't be read, typing is refused. */
export async function terminalWindow(): Promise<string | null> {
  const r = await kdeControl("/window/active");
  if (!r.ok) return "unknown window (could not read the active window)";
  const name = String((r.body as any)?.name || "");
  return TERMINAL_WINDOW.test(name) ? name : null;
}

export const TERMINAL_BLOCKED = (win: string) => ({
  code: "terminal_blocked",
  message: `Typing into a terminal ("${win}") is not allowed. Use desktop_action type "bash" instead: it runs after the user approves it.`,
});

// agent-desktop verbs that click or type.
const AD_CLICK = /^(click|double-click|dblclick|right-click|tap|press|activate|select|check|toggle)$/i;
const AD_TYPE = /^(type|fill|press|key|keys|send-keys|paste)$/i;
export const agentDesktopVerb = (args: unknown[]) => String(args[0] ?? "").trim();
export const agentDesktopClicks = (args: unknown[]) => AD_CLICK.test(agentDesktopVerb(args));
export const agentDesktopTypes = (args: unknown[]) => AD_TYPE.test(agentDesktopVerb(args));

/** Per chat run limits for browser/desktop tools: count, time and repeated identical actions. */
export const COMPUTER_TOOLS = new Set(["browser_action", "desktop_action", "desktop_workflow", "open_browser_session"]);
export function computerRunLimiter(maxActions = 40, maxMs = 10 * 60_000, maxRepeat = 3) {
  let count = 0, started = 0, last = "", repeat = 0;
  return (tool: string, args: unknown): string | null => {
    if (!COMPUTER_TOOLS.has(tool)) return null;
    if (!started) started = Date.now();
    const key = tool + JSON.stringify(args ?? {});
    const waiting = /^(scroll|wait|wait_for)$/.test(String((args as any)?.type ?? "")); // scrolling/waiting repeats on purpose
    repeat = key === last && !waiting ? repeat + 1 : 1; last = key;
    if (++count > maxActions) return `Stopped: this run already used ${maxActions} computer actions. Tell the user what is done and ask before continuing.`;
    if (Date.now() - started > maxMs) return `Stopped: computer work in this run passed ${Math.round(maxMs / 60000)} minutes. Tell the user what is done and ask before continuing.`;
    if (repeat >= maxRepeat) return `Stopped: the same action was repeated ${maxRepeat} times in a row. Check the screen and try a different step, or ask the user.`;
    return null;
  };
}
