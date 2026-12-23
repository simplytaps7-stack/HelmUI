// Spoken times for the companion: "tomorrow at 9", "every Monday and Thursday at 8pm", "in 20 minutes", in the person's own time zone.
export const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];
const MONTHS = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"];
const DAY_MS = 86_400_000;

export function localParts(d: Date, tz: string) {
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-CA", { timeZone: tz, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" }).formatToParts(d).map((x) => [x.type, x.value]));
  const date = `${p.year}-${p.month}-${p.day}`;
  return { date, time: `${p.hour}:${p.minute}`, dow: new Date(`${date}T12:00:00Z`).getUTCDay() };
}
export function zonedToUtc(date: string, time: string, tz: string) {
  const want = Date.parse(`${date}T${time}:00Z`);
  const shown = (t: number) => { const p = localParts(new Date(t), tz); return Date.parse(`${p.date}T${p.time}:00Z`); };
  const first = want - (shown(want) - want);
  return new Date(first + (want - shown(first))); // second pass: the first guess can sit on the other side of a clock change
}
export const addDays = (date: string, n: number) => new Date(Date.parse(`${date}T12:00:00Z`) + n * DAY_MS).toISOString().slice(0, 10);
export function nextOccurrence(time: string, days: number[], tz: string, after: Date) {
  const today = localParts(after, tz).date;
  for (let i = 0; i <= 8; i++) {
    const date = addDays(today, i), at = zonedToUtc(date, time, tz);
    if (at > after && (!days.length || days.includes(new Date(`${date}T12:00:00Z`).getUTCDay()))) return at;
  }
  return null;
}
export const sayTime = (time: string) => { const [h, m] = time.split(":").map(Number); return `${h % 12 || 12}${m ? `:${String(m).padStart(2, "0")}` : ""} ${h < 12 ? "am" : "pm"}`; };
export const sayDays = (days: number[]) => !days.length ? "" : days.length === 7 ? "every day" : `every ${days.map((d) => DAYS[d]).join(", ").replace(/, ([^,]*)$/, " and $1")}`;
export function sayAt(at: Date, tz: string, now = new Date()) {
  const a = localParts(at, tz), today = localParts(now, tz).date;
  const day = a.date === today ? "today" : a.date === addDays(today, 1) ? "tomorrow" : new Date(`${a.date}T12:00:00Z`).toLocaleDateString("en-GB", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" });
  return `${day} at ${sayTime(a.time)}`;
}

export type When = { times: string[]; days: number[]; date: string | null; at: Date | null; unsupported: boolean; rest: string };
export function parseWhen(text: string, tz: string, now = new Date()): When {
  let rest = ` ${text} `;
  const take = (re: RegExp) => { const m = rest.match(re); if (m) rest = rest.replace(m[0], " "); return m; };
  const out: When = { times: [], days: [], date: null, at: null, unsupported: false, rest: "" };
  const today = localParts(now, tz);

  if (/\bevery (?:other|second|few|\d+|two|three|four|six|eight|month|hour|week\b(?! on))|\bfortnight|\bmonthly\b|\bhourly\b/i.test(rest)) out.unsupported = true;
  const inM = take(/\bin (?:about )?(\d+|an?|half an)\s*(minutes?|mins?|hours?|hrs?)(?:'?s? time)?\b/i);
  if (inM) { const n = /^half/i.test(inM[1]) ? 0.5 : /^an?$/i.test(inM[1]) ? 1 : Number(inM[1]); out.at = new Date(now.getTime() + n * (/^h/i.test(inM[2]) ? 3_600_000 : 60_000)); }

  let part = ""; // morning / afternoon / evening / night: fixes am/pm and gives a default time
  const every = take(/\b(?:every|each) (morning|afternoon|evening|night)\b/i);
  if (every) { part = every[1].toLowerCase(); out.days = [0, 1, 2, 3, 4, 5, 6]; }
  if (take(/\b(?:every|each) ?day\b|\bdaily\b/i)) out.days = [0, 1, 2, 3, 4, 5, 6];
  if (take(/\b(?:every|each|on) weekdays?\b|\bon weekdays\b/i)) out.days = [1, 2, 3, 4, 5];
  if (take(/\b(?:every|each) weekend\b|\bon weekends\b/i)) out.days = [0, 6];
  const dayRe = "(?:sun|mon|tues|wednes|thurs|fri|satur)day";
  const list = take(new RegExp(`\\b(?:every|each)\\s+${dayRe}s?(?:\\s*(?:,|and|&)\\s*(?:every\\s+)?${dayRe}s?)*\\b`, "i")) ?? take(new RegExp(`\\bon\\s+${dayRe}s(?:\\s*(?:,|and|&)\\s*${dayRe}s)*\\b`, "i"));
  if (list) out.days = [...new Set([...list[0].matchAll(new RegExp(dayRe, "gi"))].map((m) => DAYS.findIndex((d) => d.toLowerCase() === m[0].toLowerCase())))].sort();

  if (take(/\bday after tomorrow\b/i)) out.date = addDays(today.date, 2);
  else if (take(/\btomorrow\b/i)) out.date = addDays(today.date, 1);
  else if (take(/\btoday\b/i)) out.date = today.date;
  else if (take(/\btonight\b/i)) { out.date = today.date; part = "night"; }
  if (!out.days.length && !out.date) {
    const wd = take(new RegExp(`\\b(?:on |next |this |coming )*(${dayRe})\\b`, "i"));
    if (wd) { const dow = DAYS.findIndex((d) => d.toLowerCase() === wd[1].toLowerCase()); out.date = addDays(today.date, ((dow - today.dow + 7) % 7) || 7); }
    const md = take(new RegExp(`\\b(?:on )?(?:the )?(\\d{1,2})(?:st|nd|rd|th)?(?: of)? (${MONTHS.join("|")})\\b`, "i"));
    const dm = md ? null : take(new RegExp(`\\b(?:on )?(${MONTHS.join("|")}) (\\d{1,2})(?:st|nd|rd|th)?\\b`, "i"));
    const day = Number(md?.[1] ?? dm?.[2]), mon = MONTHS.indexOf((md?.[2] ?? dm?.[1] ?? "").toLowerCase());
    if (day >= 1 && day <= 31 && mon >= 0) {
      const y = Number(today.date.slice(0, 4)), iso = (yr: number) => `${yr}-${String(mon + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
      if (new Date(`${iso(y)}T12:00:00Z`).getUTCDate() === day) out.date = iso(y) < today.date ? iso(y + 1) : iso(y);
    }
  }
  const p = take(/\b(?:in the |this )(morning|afternoon|evening)\b|\bat (night)\b/i);
  if (p) { part = (p[1] || p[2]).toLowerCase(); if (/this/i.test(p[0]) && !out.date) out.date = today.date; }

  const push = (h: number, m: number, half?: string) => {
    if (h > 23 || m > 59) return;
    if (half) { if (h > 12) return; h = (h % 12) + (/^p/i.test(half) ? 12 : 0); }
    else if (h <= 12 && part) { if (part !== "morning" && h < 12) h += 12; else if (part === "morning" && h === 12) h = 0; }
    else if (h >= 1 && h <= 6) h += 12; // "at 3" means the afternoon
    const t = `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
    if (!out.times.includes(t)) out.times.push(t);
  };
  let m: RegExpMatchArray | null;
  while ((m = take(/(?:\b(?:at|and|,)\s*)?\b(\d{1,2})(?:[:.](\d{2}))?\s*(a\.?m|p\.?m)\b\.?/i))) push(Number(m[1]), Number(m[2] || 0), m[3]);
  while ((m = take(/(?:\b(?:at|and)\s+)?\b(\d{1,2})[:.](\d{2})\b/i))) push(Number(m[1]), Number(m[2]));
  while ((m = take(/\bat\s+(\d{1,2})(?:\s*o'?clock)?\b(?!\s*(?:minutes|hours|%))/i))) push(Number(m[1]), 0);
  if (take(/\b(?:at )?(?:noon|midday|lunch ?time)\b/i)) push(12, 0, "pm");
  if (take(/\b(?:at )?bed ?time\b/i)) push(9, 0, "pm");
  if (!out.times.length && part && !out.at) out.times.push(({ morning: "09:00", afternoon: "14:00", evening: "18:00", night: "20:00" } as Record<string, string>)[part]);
  out.times.sort();
  out.rest = rest.replace(/\s+/g, " ").replace(/^[\s,.;-]+|[\s,.;-]+$/g, "").replace(/\s+(?:at|on|and|by|for)$/i, "");
  return out;
}
// The moments a request means. Empty when the time is missing or already past.
export function resolveWhen(w: When, tz: string, now = new Date()): { time: string; days: number[]; at: Date }[] {
  if (w.at) return [{ time: localParts(w.at, tz).time, days: [], at: w.at }];
  return w.times.flatMap((time) => {
    const at = w.date && !w.days.length ? zonedToUtc(w.date, time, tz) : nextOccurrence(time, w.days, tz, now);
    return at && at > now ? [{ time, days: w.days, at }] : [];
  });
}
