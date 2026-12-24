// Pure text rules for legal documents (no DB, no AI): dates, sentences, hierarchy, citations, events, deadlines.
import { createHash } from "node:crypto";

export type PageText = { page: number; text: string };
export type FactStatus = "alleged" | "verified" | "admitted" | "disputed";
export type EventCandidate = { eventDate: string | null; title: string; description: string; eventType: string; factStatus: FactStatus; page: number; quote: string; confidence: number };
export type UnitCandidate = { unitType: string; refLabel: string; title: string; page: number; charStart: number; pageEnd: number; parent: number | null };

export const squash = (s: string) => String(s || "").replace(/\s+/g, " ").trim();
export const norm = (s: string) => squash(s).toLowerCase().replace(/[“”„]/g, '"').replace(/[‘’`]/g, "'").replace(/[–—]/g, "-");
export const sha = (s: string | Buffer) => createHash("sha256").update(s).digest("hex");
export const fingerprint = (...parts: unknown[]) => sha(parts.map((p) => norm(String(p ?? ""))).join("|"));
export const quoteInText = (quote: string, text: string) => norm(quote).length >= 8 && norm(text).includes(norm(quote));

const STOP = new Set("the a an and or of to in on for by with from as at is are was were be been being that this these those it its which who whom whose what when where why how can could may might shall should will would must not no any all under upon into than then there their his her our your you we they he she if whether about between does did do has have had please find show tell me give law legal case explain".split(" "));
export function searchTerms(q: string): string[] {
  const words = norm(q).match(/[\p{L}\p{M}\p{N}]+/gu) || [];
  return [...new Set(words.filter((w) => (w.length > 2 || /\d/.test(w)) && !STOP.has(w)))].slice(0, 24);
}

const MONTHS = ["january", "february", "march", "april", "may", "june", "july", "august", "september", "october", "november", "december"];
const MON = "(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)";
const DATE_RES: [RegExp, (m: RegExpMatchArray) => [number, number, number]][] = [
  [/\b(\d{4})-(\d{1,2})-(\d{1,2})\b/gi, (m) => [+m[1], +m[2], +m[3]]],
  [/\b(\d{1,2})[./-](\d{1,2})[./-](\d{4})\b/gi, (m) => [+m[3], +m[2], +m[1]]], // day first, as used by Indian courts
  [new RegExp(`\\b(\\d{1,2})(?:st|nd|rd|th)?\\s+(?:day\\s+of\\s+)?${MON}\\.?,?\\s+(\\d{4})\\b`, "gi"), (m) => [+m[3], monthNo(m[2]), +m[1]]],
  [new RegExp(`\\b${MON}\\.?\\s+(\\d{1,2})(?:st|nd|rd|th)?,?\\s+(\\d{4})\\b`, "gi"), (m) => [+m[3], monthNo(m[1]), +m[2]]],
];
function monthNo(s: string) { return MONTHS.findIndex((x) => x.startsWith(s.toLowerCase().slice(0, 3))) + 1; }
export function isoDate(y: number, m: number, d: number): string | null {
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (y < 1700 || y > 2200 || dt.getUTCFullYear() !== y || dt.getUTCMonth() !== m - 1 || dt.getUTCDate() !== d) return null;
  return dt.toISOString().slice(0, 10);
}
export function findDates(text: string): { iso: string; index: number; raw: string }[] {
  const out: { iso: string; index: number; raw: string }[] = [];
  for (const [re, pick] of DATE_RES) for (const m of text.matchAll(re)) {
    const iso = isoDate(...pick(m));
    if (iso && !out.some((o) => m.index! < o.index + o.raw.length && o.index < m.index! + m[0].length)) out.push({ iso, index: m.index!, raw: m[0] });
  }
  return out.sort((a, b) => a.index - b.index);
}

const ABBR = /(?:^|[\s(])(?:v|vs|no|nos|rs|dt|mr|mrs|ms|dr|smt|shri|sri|hon|ltd|pvt|co|art|sec|ss|s|p|pp|para|paras|vol|ed|id|cl|sub-sec|w\.e\.f|i\.e|e\.g|anr|ors|cr|crl|adv|[a-z])\.$/i;
/** Verbatim sentences (whitespace squashed; heading and "Date:" lines stand alone) with their offset in the page text. */
export function sentences(text: string): { text: string; index: number }[] {
  const out: { text: string; index: number }[] = []; let start = 0;
  const push = (end: number) => { const t = squash(text.slice(start, end)); if (t) out.push({ text: t, index: start + (text.slice(start, end).search(/\S/) || 0) }); start = end; };
  for (const m of text.matchAll(/[.?!;](?=["'”’)]*\s)|\n\s*\n|\n(?=\s*(?:\(?\d{1,3}[.)]|\([a-z]\))\s)|(?<=(?:^|\n)[^\S\n]*(?:(?:[Dd]ated?|DATED?)\b[^\n]{0,40}\d{4}\.?|\p{Lu}{4,}[\p{Lu}\d .,&'()-]{0,60})[^\S\n]*)\n/gu)) {
    const end = m.index! + m[0].length;
    if (m[0] === "." && (ABBR.test(text.slice(Math.max(0, end - 10), end)) || !/^["'”’)]*\s+["'“‘(]*[\p{Lu}\p{Lo}\d]/u.test(text.slice(end)) || /(?:^|\n)\s*\d{1,3}[A-Z]{0,2}\.$/.test(text.slice(Math.max(0, end - 8), end)))) continue;
    push(end);
  }
  push(text.length);
  return out;
}

/** Best verbatim passage for the search terms: the densest run of up to 3 sentences. */
export function bestPassage(text: string, terms: string[], maxChars = 600): { quote: string; index: number; hits: number } {
  const ss = sentences(text); let best = { quote: "", index: 0, hits: -1 };
  const stems = terms.map((t) => t.length > 5 ? t.slice(0, -2) : t);
  const hit = ss.map((s) => { const n = norm(s.text); return new Set(stems.filter((t) => n.includes(t))); });
  for (let i = 0; i < ss.length; i++) {
    let quote = ""; const seen = new Set<string>();
    for (let j = i; j < Math.min(ss.length, i + 3); j++) {
      const next = quote ? `${quote} ${ss[j].text}` : ss[j].text;
      if (quote && next.length > maxChars) break;
      quote = next; hit[j].forEach((h) => seen.add(h));
      const hits = seen.size - (j - i) * 0.25;
      if (hits > best.hits) best = { quote: quote.slice(0, maxChars), index: ss[i].index, hits };
    }
  }
  return best;
}

const RX_CITE: [string, RegExp][] = [
  ["case", /\bAIR\s+\d{4}\s+(?:SC|[A-Z][A-Za-z&]{1,12})\s+\d{1,5}\b/g],
  ["case", /\(\d{4}\)\s*\d{1,3}\s+(?:SCC|SCR|SCALE|KLT|DLT|ILR|Bom\.?\s?CR|All\.?\s?ER|WLR|AC|Cri\s?LJ)(?:\s*\([A-Za-z&. ]{1,12}\))?\s+\d{1,5}\b/g],
  ["case", /\[\d{4}\]\s*(?:\d{1,3}\s+)?(?:SCR|S\.C\.R\.|WLR|AC|QB|KB|All ER|UKSC|EWCA(?:\s+Civ)?|EWHC)\s+\d{1,5}\b/g],
  ["case", /\b\d{4}\s+(?:INSC|SCC\s?On\s?Line\s+[A-Z][A-Za-z]{0,6}|Cri\s?LJ)\s+\d{1,6}\b/g],
  ["case", /\b\d{4}:[A-Z]{2,6}(?::[A-Z-]{2,6})?:\d{1,6}\b/g],
  ["article", /\bArticles?\s+\d{1,3}[A-Z]{0,2}(?:\(\d+\))?(?:\([a-z]\))?(?:\s+of\s+the\s+Constitution(?:\s+of\s+India)?)?/g],
  ["statute", /\bSections?\s+\d{1,4}[A-Z]{0,2}(?:\(\d+\))?(?:\([a-z]\))?(?:\s+of\s+the\s+(?:[A-Z][\w&'’-]*|of|and|the|for|to|\([A-Za-z &]+\))(?:\s+(?:[A-Z][\w&'’-]*|of|and|the|for|to|\([A-Za-z &]+\)))*(?:,?\s+\d{4})?)?/g],
  ["rule", /\bOrder\s+[IVXLC]+[A-Z]?\s*,?\s*Rule\s+\d{1,3}[A-Z]?/g],
];
export function findCitations(text: string): { kind: string; raw: string; normalized: string }[] {
  const flat = squash(text); const out = new Map<string, { kind: string; raw: string; normalized: string }>();
  for (const [kind, re] of RX_CITE) for (const m of flat.matchAll(re)) {
    const raw = m[0].replace(/\s+(?:of|and|the|for|to)$/i, "").slice(0, 400); const normalized = norm(raw).replace(/[.,]/g, "").replace(/on\s?line/g, "online");
    if (!out.has(normalized)) out.set(normalized, { kind, raw, normalized });
  }
  return [...out.values()];
}
/** Citations present in `text` that none of the given source texts contain. */
export function unsupportedCitations(text: string, sources: string[]): string[] {
  const pool = sources.map((s) => norm(s).replace(/[.,]/g, "").replace(/on\s?line/g, "online")).join(" \n ");
  return findCitations(text).filter((c) => !pool.includes(c.normalized)).map((c) => c.raw);
}

const EVENT_TYPES: [string, RegExp][] = [
  ["judgment", /\b(judg?ment|decree|convicted|acquitted|sentenced)\b/i],
  ["order", /\b(order(?:ed)?|directed|stay(?:ed)?|injunction|bail|disposed|dismissed|allowed)\b/i],
  ["hearing", /\b(hearing|heard|appeared|adjourned|listed)\b/i],
  ["filing", /\b(filed|petition|plaint|written statement|affidavit|application|F\.?I\.?R\.?|complaint|charge.?sheet|appeal)\b/i],
  ["notice", /\b(notice|summons|served|reply)\b/i],
  ["agreement", /\b(agreement|contract|deed|executed|signed|memorandum|lease)\b/i],
  ["payment", /\b(paid|payment|cheque|invoice|deposit(?:ed)?|remitted|transferred|refund|Rs\.?|INR|₹)\b/i],
  ["arrest", /\b(arrest(?:ed)?|detained|custody|remand)\b/i],
  ["communication", /\b(e-?mail(?:ed)?|letter|wrote|informed|message|meeting|met)\b/i],
];
export const eventTypeOf = (s: string) => EVENT_TYPES.find(([, re]) => re.test(s))?.[0] || "other";
export function factStatusOf(s: string): FactStatus {
  if (/\b(denie[sd]|disput(?:es|ed)|contested|refuted)\b/i.test(s)) return "disputed";
  if (/\b(admit(?:s|ted)|undisputed|not in dispute|admittedly)\b/i.test(s)) return "admitted";
  return "alleged"; // "verified" is only ever set by the lawyer
}

const RX_FUTURE = /\b(next\s+(?:date|hearing)|(?:be\s+)?list(?:ed)?\s+(?:the\s+matter\s+)?(?:again\s+)?(?:on|for)|adjourned\s+to|posted\s+(?:on|to|for)|stands?\s+over\s+to|put\s+up\s+on|re-?notify\s+on|on\s+or\s+before|not\s+later\s+than|renotified\s+for)\b/i;
const NUMW: Record<string, number> = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, twelve: 12, fifteen: 15, thirty: 30, sixty: 60, ninety: 90 };
const RX_WITHIN = /\bwithin\s+(?:a\s+period\s+of\s+)?(\d{1,3}|one|two|three|four|five|six|seven|eight|nine|ten|twelve|fifteen|thirty|sixty|ninety)\s*(?:\(\w+\)\s*)?(day|week|month)s?\b/i;
export function addPeriod(iso: string, n: number, unit: string): string {
  const d = new Date(`${iso}T00:00:00Z`);
  if (unit === "month") { const day = d.getUTCDate(); d.setUTCDate(1); d.setUTCMonth(d.getUTCMonth() + n); d.setUTCDate(Math.min(day, new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate())); }
  else d.setUTCDate(d.getUTCDate() + n * (unit === "week" ? 7 : 1));
  return d.toISOString().slice(0, 10);
}
export type DeadlineCandidate = { title: string; kind: "hearing" | "compliance" | "filing"; due: string; page: number; quote: string; computed: boolean };
export function extractDeadlines(pages: PageText[], documentDate?: string | null): DeadlineCandidate[] {
  const out = new Map<string, DeadlineCandidate>();
  for (const p of pages) for (const s of sentences(p.text)) {
    if (s.text.length > 700) continue;
    const kind = /\b(hearing|list(?:ed)?|adjourned|posted|stands? over|put up|re-?notif)/i.test(s.text) ? "hearing" : /\b(file|reply|written statement|rejoinder|affidavit|appeal)\b/i.test(s.text) ? "filing" : "compliance";
    const f = s.text.match(RX_FUTURE);
    const d = f && findDates(s.text).find((x) => x.index >= f.index!);
    let due = d?.iso, computed = false;
    if (!due && documentDate) { // counted from the date of the order: always flagged as computed for the lawyer to check
      const w = s.text.match(RX_WITHIN);
      if (w && /\b(shall|directed|must|file|pay|comply|deposit|submit)\b/i.test(s.text)) { due = addPeriod(documentDate, NUMW[w[1].toLowerCase()] ?? Number(w[1]), w[2].toLowerCase()); computed = true; }
    }
    if (due && !out.has(`${kind}:${due}`)) out.set(`${kind}:${due}`, { title: `${kind === "hearing" ? "Hearing" : kind === "filing" ? "Filing due" : "Compliance due"}: ${clip(s.text, 120)}`, kind, due, page: p.page, quote: s.text, computed });
  }
  return [...out.values()];
}
export const clip = (s: string, n: number) => { const t = squash(s); return t.length <= n ? t : `${t.slice(0, n - 1).replace(/\s+\S*$/, "")}…`; };

/** Dated statements in a document, each with its exact quote and page. Next-hearing style sentences are deadlines, not history. */
export function extractEvents(pages: PageText[]): EventCandidate[] {
  const out = new Map<string, EventCandidate>();
  for (const p of pages) for (const s of sentences(p.text)) {
    if (s.text.length < 18 || s.text.length > 900) continue;
    const future = s.text.match(RX_FUTURE);
    const dates = findDates(s.text).filter((d) => !future || d.index < future.index!);
    if (!dates.length) continue;
    const words = s.text.replace(/[\d./:-]+/g, " ").trim().split(/\s+/).filter((w) => /\p{L}{2}/u.test(w));
    if (words.length < 3) continue; // bare date lines
    const eventType = eventTypeOf(s.text);
    const k = `${dates[0].iso}|${norm(s.text)}`;
    if (!out.has(k)) out.set(k, { eventDate: dates[0].iso, title: clip(s.text.replace(/^\(?[\divx]{1,4}[.)]\s*/i, ""), 110), description: s.text, eventType, factStatus: factStatusOf(s.text), page: p.page, quote: s.text, confidence: (eventType === "other" ? 45 : 70) - (dates.length > 1 ? 15 : 0) });
  }
  return [...out.values()];
}

const tokens = (s: string) => new Set(searchTerms(s).filter((t) => !/^\d+$/.test(t)));
export function similarity(a: string, b: string): number {
  const x = tokens(a), y = tokens(b); if (!x.size || !y.size) return 0;
  let n = 0; x.forEach((t) => { if (y.has(t)) n++; });
  return n / (x.size + y.size - n);
}

const RANK: Record<string, number> = { part: 0, chapter: 1, article: 2, section: 2, paragraph: 2, subsection: 3 };
/** Book -> Part -> Chapter -> Article/Section -> Subsection (paragraph numbers for judgments), with page and offset. */
export function extractUnits(pages: PageText[], kind: string): UnitCandidate[] {
  const main = kind === "constitution" ? "article" : kind === "judgment" ? "paragraph" : "section";
  type Raw = Omit<UnitCandidate, "pageEnd" | "parent"> & { abs: number };
  const raw: Raw[] = []; let abs = 0; let current = "";
  for (const p of pages) {
    let off = 0;
    for (const line of p.text.split("\n")) {
      const l = squash(line); const at = { page: p.page, charStart: off, abs: abs + off }; let m: RegExpMatchArray | null;
      const toc = /\.{3,}\s*\d*$|\s\d{1,4}$/.test(l) && l.length < 160 && !/[.;:—-]\s*\d{1,4}$/.test(l.replace(/\.{3,}/, ""));
      if (toc && /\.{3,}/.test(l)) { off += line.length + 1; continue; }
      if ((m = l.match(/^(PART|CHAPTER|Part|Chapter)\s+([IVXLCDM]+[A-Z]?|\d{1,3}[A-Z]?)\b[\s.:—-]*(.*)$/))) raw.push({ unitType: m[1].toLowerCase(), refLabel: `${m[1][0]}${m[1].slice(1).toLowerCase()} ${m[2]}`, title: clip(m[3], 200), ...at });
      else if (main !== "paragraph" && (m = l.match(/^(Article|Section|Sec\.|Art\.)\s+(\d{1,4}[A-Z]{0,2})\b[\s.:—-]*(.*)$/)) && !/^(of|and|or|to|is|was|shall|read)\b/.test(m[3])) { current = m[2]; raw.push({ unitType: /^A/.test(m[1]) ? "article" : "section", refLabel: `${/^A/.test(m[1]) ? "Article" : "Section"} ${m[2]}`, title: clip(m[3].split(/\.\s*[—–-]|[—–]/)[0], 200), ...at }); }
      else if ((m = l.match(/^\[?(\d{1,4}[A-Z]{0,2})\.\s*(["“'(\p{Lu}].*)$/u))) {
        if (main === "paragraph") raw.push({ unitType: main, refLabel: `Para ${m[1]}`, title: clip(m[2], 90), ...at });
        else { current = m[1]; raw.push({ unitType: main, refLabel: `${main === "article" ? "Article" : "Section"} ${m[1]}`, title: clip(m[2].split(/\.\s*[—–-]|[—–]|\.\s+(?=[(A-Z])/)[0].replace(/\.$/, ""), 200), ...at }); }
      } else if (current && ["constitution", "act"].includes(kind) && (m = l.match(/^\((\d{1,2}[A-Z]?)\)\s+(.{3,})$/))) raw.push({ unitType: "subsection", refLabel: `${main === "article" ? "Article" : "Section"} ${current}(${m[1]})`, title: clip(m[2], 90), ...at });
      off += line.length + 1;
    }
    abs += p.text.length + 1;
  }
  // The arrangement/contents list repeats every heading: keep the occurrence with the longest text after it.
  const body = raw.map((r, i) => (raw[i + 1]?.abs ?? abs) - r.abs); const best = new Map<string, number>();
  raw.forEach((r, i) => { const k = r.unitType === "chapter" ? `${r.refLabel}|${norm(r.title)}` : r.refLabel; const b = best.get(k); if (b === undefined || body[i] > body[b] || (RANK[r.unitType] < 2 && body[i] === body[b])) best.set(k, i); });
  const keep = [...best.values()].sort((a, b) => a - b).map((i) => raw[i]);
  const lastPage = pages.at(-1)?.page ?? 1; const stack: number[] = [];
  return keep.map((r, i) => {
    while (stack.length && RANK[keep[stack.at(-1)!].unitType] >= RANK[r.unitType]) stack.pop();
    const parent = stack.at(-1) ?? null; stack.push(i);
    const next = keep.slice(i + 1).find((x) => RANK[x.unitType] <= RANK[r.unitType]);
    const { abs: _abs, ...rest } = r;
    return { ...rest, parent, pageEnd: next ? Math.max(r.page, next.charStart === 0 ? next.page - 1 : next.page) : lastPage };
  });
}
