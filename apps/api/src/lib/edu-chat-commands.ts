import { actorFor, fmt, saveEduSettings } from "./edu-core.js";
import { attention, dailyBrief, type AttentionItem } from "./edu-ops.js";
import { EDU_PLAYBOOKS } from "./edu-workflows.js";

// Education chat commands answered from saved data, no model needed. Null = not a command; chat goes on to workflows and the model.
type Card = { kind: "table"; title: string; columns: string[]; rows: string[][] };
const table = (title: string, columns: string[], rows: string[][]): Card => ({ kind: "table", title, columns, rows: rows.length ? rows : [columns.map((_, i) => (i ? "" : "None"))] });
const itemRows = (items: AttentionItem[]) => items.slice(0, 25).map((i) => [i.severity, i.title, i.detail]);

export async function runEduCommand(user: { id: string }, prompt: string): Promise<{ text: string; card?: Card } | null> {
  const p = prompt.trim().toLowerCase().replace(/[.!?]+$/, "").replace(/\s+/g, " ");
  if (p.length > 80) return null; // commands are short and matched whole, so ordinary chat is never taken over
  const is = (re: RegExp) => re.test(p);
  const kind = is(/^\/?(?:daily |morning |teaching |today's |my )?brief(?: for today)?$/) ? "brief" : is(/^\/?(?:show |what )?(?:needs |my )?attention(?: list)?$/) ? "attention"
    : is(/^(?:show |list |who are (?:the |my )?)?(?:at[- ]risk students|students at risk)$/) ? "risk" : is(/^(?:pause|stop) (?:all )?(?:education )?(?:automation|reminders)$/) ? "pause"
    : is(/^(?:resume|start) (?:all )?(?:education )?(?:automation|reminders)$/) ? "resume" : is(/^(?:\/workflows?|(?:show |list )?(?:my )?(?:education )?workflows)$/) ? "workflows" : null;
  if (!kind) return null;
  const actor = await actorFor(user.id); const role = actor.role;
  if (role !== "teacher" && role !== "student") return null;
  if (kind === "brief") { const b = await dailyBrief(actor); return { text: b.text, card: table("Today", ["When", "What", "Detail"], [...b.sessions.map((s) => [fmt(new Date(s.startsAt), b.timezone), s.className, s.topic || s.room]), ...itemRows(b.attention)]) }; }
  if (kind === "pause" || kind === "resume") { await saveEduSettings(user.id, { paused: kind === "pause" }); return { text: kind === "pause" ? "Paused. No reminders and no new messages until you say \"resume automation\". Workflows you start yourself still run." : "Resumed. Reminders and message drafts are on again." }; }
  if (kind === "workflows") return { text: `Type "run ${EDU_PLAYBOOKS[role][0].code}" to start one. Steps that publish, release or send wait for your approval.`, card: table("Workflows", ["Code", "Name", "What it does"], EDU_PLAYBOOKS[role].map((w) => [w.code, w.name.replace(`${w.code} `, ""), w.description])) };
  const items = await attention(actor);
  if (kind === "risk") { if (role !== "teacher") return { text: "That list is only for teachers." }; const r = items.filter((i) => i.type === "student_risk"); return { text: r.length ? `${r.length} student${r.length === 1 ? "" : "s"} may need support.` : "No student is over the limits in your settings.", card: table("Students who may need support", ["Level", "Student", "Why"], itemRows(r)) }; }
  return { text: items.length ? `${items.length} item${items.length === 1 ? "" : "s"} need attention.` : "Nothing needs attention right now.", card: table("Needs attention", ["Level", "What", "Detail"], itemRows(items)) };
}
