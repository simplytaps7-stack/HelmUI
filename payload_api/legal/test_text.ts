// Run: cd apps/api && npx tsx ../../payload_api/legal/test_text.ts
import assert from "node:assert/strict";
import { addPeriod, bestPassage, extractDeadlines, extractEvents, extractUnits, findCitations, findDates, quoteInText, searchTerms, sentences, similarity, unsupportedCitations } from "../../apps/api/src/lib/legal-text.js";

assert.deepEqual(findDates("on 12.03.2024, 5th day of May, 2023, March 1, 2022 and 2021-02-30").map((d) => d.iso), ["2024-03-12", "2023-05-05", "2022-03-01"]); // 30 Feb rejected
assert.equal(addPeriod("2026-01-31", 1, "month"), "2026-02-28");
assert.equal(sentences("Ram v. Shyam was heard. Notice dt. 5.1.2024 was served by Mr. Rao. Done.").length, 3);

const pages = [{ page: 3, text: "The parties signed an agreement on 12.03.2023 at Delhi. The respondent denied receiving the notice dated 5 June 2023.\n\nList the matter on 14.02.2027 for hearing. The respondent shall file a reply within four weeks." }];
const ev = extractEvents(pages);
assert.deepEqual(ev.map((e) => [e.eventDate, e.eventType, e.factStatus, e.page]), [["2023-03-12", "agreement", "alleged", 3], ["2023-06-05", "notice", "disputed", 3]]);
assert(ev.every((e) => quoteInText(e.quote, pages[0].text)));
assert.deepEqual(extractDeadlines(pages, "2027-01-01").map((d) => [d.kind, d.due, d.computed]), [["hearing", "2027-02-14", false], ["filing", "2027-01-29", true]]);
assert.equal(extractDeadlines(pages).length, 1); // no order date: a period is never guessed

const cites = findCitations("See AIR 1973 SC 1461, (2017) 10 SCC 1 and Section 138 of the Negotiable Instruments Act, 1881 with Article 21 of the Constitution of India.");
assert.deepEqual(cites.map((c) => c.kind).sort(), ["article", "case", "case", "statute"]);
assert.deepEqual(unsupportedCitations("Relied on (2017) 10 SCC 1 and (2099) 1 SCC 999.", ["... (2017) 10 SCC 1 ..."]), ["(2099) 1 SCC 999"]);

const act = [{ page: 1, text: "ARRANGEMENT OF SECTIONS\nCHAPTER I\n1. Short title.\n2. Definitions.\nCHAPTER II\n3. Penalty for default." },
  { page: 2, text: "CHAPTER I\nPRELIMINARY\n1. Short title.—This Act may be called the Test Act.\n2. Definitions.—In this Act, unless the context otherwise requires,\n(1) court means a civil court;" },
  { page: 3, text: "CHAPTER II\n3. Penalty for default.—Whoever fails to pay shall be liable to a fine." }];
const units = extractUnits(act, "act");
assert.deepEqual(units.map((u) => [u.refLabel, u.page, u.pageEnd]), [["Chapter I", 2, 2], ["Section 1", 2, 2], ["Section 2", 2, 2], ["Section 2(1)", 2, 2], ["Chapter II", 3, 3], ["Section 3", 3, 3]]);
assert.equal(units[5].parent, 4); assert.equal(units[3].parent, 2); assert.equal(units[5].title, "Penalty for default");
assert.deepEqual(extractUnits([{ page: 1, text: "1. Leave granted.\n2. The appellant challenges the order." }], "judgment").map((u) => u.refLabel), ["Para 1", "Para 2"]);

assert(bestPassage(act[2].text, searchTerms("What is the penalty for failing to pay?")).quote.includes("fails to pay"));
assert(similarity("Agreement was signed at Delhi", "The agreement signed at Delhi by parties") >= 0.6);
const letter = extractEvents([{ page: 1, text: "LEGAL NOTICE\nDate: 12 March 2024\nThe parties signed the sale agreement on 5 January 2024." }]);
assert.deepEqual(letter.map((e) => [e.eventDate, e.quote]), [["2024-01-05", "The parties signed the sale agreement on 5 January 2024."]]); // the letter's own date line must not swallow the first fact
console.log("legal text rules: all checks passed");
