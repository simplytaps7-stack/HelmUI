# HelmUI: Legal, Copyright & IP Compliance Audit

**Date:** 25 Dec 2026 · **Scope:** branch `Domain-Plan-04-Real-Estate-AI-Operations-Workspace` at `6e77718`, 481 tracked files, 349 production npm packages, local configuration (host names only; no secret values were read out or reproduced).
**Method:** read-only. File inventory, git authorship history, embedded image metadata (EXIF / XMP / C2PA), installed licence files, a secret scan of all files and all git history, a code review of consent, retention and outreach, and web checks of licence terms and laws (sources at the end).
**Not changed:** no project file was modified, removed or replaced.

> **This is a technical evidence report, not legal advice.** It separates confirmed technical facts from legal risk assessments. Every legal conclusion here needs review by a qualified lawyer in each market (UAE, and India/EU if applicable) before commercial launch. It does **not** claim the product is legally safe.

## Fix log (25 Dec 2026, owner approved "Fix technical items")

| ID | Fix | Where | Verified |
|---|---|---|---|
| PRV-02 | Testimonial-publish box now starts **unticked**; the person must tick it | `apps/web/src/real-estate/Feedback.tsx` | web typecheck + build; `test_feedback.py` 33/33 |
| REG-01 (part) | Default call/message window **09:00–18:00 Asia/Dubai** (was 08:00–21:00). Existing saved settings are **not** changed; owners who saved a wider window keep it until they change or reset it. | `apps/api/src/routes/re-leads.ts` | `test_re_settings` 18/18, `test_re_cadence` 10/10, `test_re_settings_reset` 29/29, `test_re_m22` 32/32, `test_re_leads` 40/40, `test_re_agent_replies` 19/19, `test_re_outreach` 13/13, `test_re_safety_evals` 16/16 |
| IMG-03 | Unused `login-bg.jpg` deleted | `apps/web/public/` | no references in code |
| SEC-02 | `heic2any` 0.0.4 (MIT) bundled from npm; no code is loaded from esm.sh at runtime | `apps/web/src/AgentScreens.tsx`, `apps/web/package.json` | web build; 0 `esm.sh` strings in `dist/assets` |
| AI-01 | Main AI moved off the free Kilo route to **Groq `openai/gpt-oss-120b`**, fallback Groq `openai/gpt-oss-20b` (this environment's `.env`; the owner's own machines need the same change). New startup + Settings warning whenever a main or fallback model is a free route (`isFreeModelRoute`). `.env.example` documents the recommended setup. | `apps/api/src/config/env.ts`, `routes/workspace-settings.ts`, `.env.example` | live call through `aiComplete` answered by `openai/gpt-oss-120b`; `test_re_llm_fallback` 11/11 (incl. detector cases); settings 18/18, settings_reset 29/29, ai_replies 9/9; api typecheck + build |

**Still open from AI-01:** turn on **Zero Data Retention** in the Groq console (Data Controls) and accept Groq's DPA, which only the account owner can do. The fallback is now on the same provider (no second-provider redundancy). The Kilo key is still stored, commented out, in the local `.env`.

**Still open from REG-01:** a Do-Not-Call Registry (DNCR) check needs TDRA registry access; call-recording announcement not yet added. Every other item in the master table is unchanged and still **Open**.

---

## 1. Executive Legal Risk Report

| Level | Count | Headline |
|---|---|---|
| CRITICAL | 0 | No evidence of copied competitor assets, pirated paid assets, copyleft-only (GPL/AGPL) code or leaked secrets. |
| HIGH | 4 | (1) Client personal data goes to a **free AI route that may log or train on prompts**; (2) **no privacy policy, terms or notices** in the app; (3) **default call/message window 08:00–21:00 is wider than the UAE telemarketing window (09:00–18:00)**; (4) **trademark clearance for "Helm/HelmUI" not done**, and "Helm" is a well-known software name. |
| MEDIUM | 8 | Pre-ticked testimonial consent; avatars with unknown origin; AI-generated mascot (OpenAI) used as the brand icon; no third-party notices file; LiveKit model licence condition; unpinned code loaded from a CDN at runtime; no deletion/retention for feedback data; Unsplash photos without a source record. |
| LOW | 6 | Google Fonts IP transfer; OSM tile policy; real organisation in mock data; third-party names; unused downloaded image; demo accounts. |
| UNVERIFIED | 6 | Ownership of AI-assisted code; full accessibility (WCAG); pitch-deck claims; processor terms (Groq, Composio, LiveKit); jurisdiction facts; UAE PDPL executive regulations status. |
| COMPLIANT (evidence-backed) | 5 | No secrets in the repo or its history; AI disclosure on outbound messages and calls; opt-out and "do not call" honoured; all `<img>` have alt text; dependency licences permit commercial SaaS use. |

**Bottom line:** The codebase is mostly made of permissively licensed parts and contains no copied commercial assets that I could find. The main legal exposure is **operational and privacy**, not copyright:
- where client data is sent;
- missing policies and notices;
- consent design;
- UAE calling rules;
- brand clearance.

All of these can be fixed before launch.

---

## 2. Complete Asset Inventory

| Type | Count | Location |
|---|---|---|
| Source code (TS/TSX/JS/MJS/CJS/RS) | 183 | `apps/api`, `apps/web`, `apps/desktop`, `apps/browser-worker`, `apps/mobile` |
| Python (tests, OCR adapter) | 68 | `payload_api/*`, `infra/paddleocr-vl` |
| SQL migrations | 39 | `apps/api/src/db/migrations` |
| Docs (MD/DOC/DOCX) | 72 | `Docs/`, `design/`, `skills/` |
| Raster images | 50 (46 PNG, 3 JPG, 1 WEBP) | 41 are HelmUI's own screenshots in `Docs/real estate/screenshots` (and 2 error screenshots); 9 are app assets in `apps/web/public` and `apps/desktop` |
| SVG | 7 | `apps/web/public/favicon.svg`, `apps/web/public/re/*.svg` (6) |
| Video | 2 MP4 | `Docs/real estate/pitch/Helm_demo_2min.mp4`, `Docs/real estate/deck/Helm-demo-2min.mp4` (screen recordings of the app) |
| Decks | 3 PPTX | `Docs/real estate/pitch`, `Docs/real estate/deck` (embedded media: app screenshots + the demo videos) |
| Archive | 1 ZIP | `design/HelmUI-design-handoff.zip` (design notes and tokens only, no images) |
| Fonts | 4 families | Plus Jakarta Sans (npm), DM Sans, DM Serif Display, Playfair Display (Google Fonts CDN) |
| Icons | lucide-react (ISC) | npm |
| Remote images | 9 Unsplash photos | `Landing.tsx:65,74`, `Workspace.tsx:327,328,503–506`, `styles.css:663` |
| Remote code | 1 | `https://esm.sh/heic2any@0.0.4` (`AgentScreens.tsx:282`) |
| AI / data processors (configured) | 5 | Kilo gateway (`kilo-auto/free`), Groq (fallback LLM `openai/gpt-oss-120b` and STT `whisper-large-v3-turbo`), Composio (Gmail/Calendar), Telegram; optional OpenAI, LiveKit, Twilio, WhatsApp (Meta), HubSpot/Salesforce/Zoho |
| Datasets | none | Demo data is synthetic (`mockData.ts`, seed code) |

---

## 3. Copyright and Image Licence Report

| ID | Asset | Location / use | Evidence | Origin | Licence / status | Risk |
|---|---|---|---|---|---|---|
| IMG-01 | `capybara.png` (mascot) | `public/`; hero art in `Screens.tsx:33`; **apple-touch icon** (`index.html:10`); visually identical to `icon-192/512.png` and the desktop `icon.png` | Embedded **C2PA manifest**: signed by "OpenAI Media Service", tool `gpt-image`, `digitalSourceType = trainedAlgorithmicMedia` | **AI-generated (OpenAI)** | OpenAI's terms assign output rights to the user. Copyright protection of purely AI-made images is doubtful in many countries, so others may be able to copy it. A capybara is not a protected character. | MEDIUM: usable, but weak as an exclusive brand mark |
| IMG-02 | `avatar-bunny.jpg`, `avatar-man.jpg`, `avatar-woman.webp` | Identity avatars (`ui.tsx`, `AgentScreens.tsx`) | No metadata; added by user "Tapas15" (commit `ca8ab72`); 3D/cartoon style typical of stock or AI sites | **Unknown** | No licence evidence | UNVERIFIED → MEDIUM (replace or document) |
| IMG-03 | `login-bg.jpg` | **Not referenced anywhere** | Contains a picture of a generic login form; Adobe XMP from 2010; HP sRGB profile | **Unknown** (looks like a downloaded template image) | No licence evidence | LOW (unused; delete) |
| IMG-04 | 9 Unsplash photos (IDs `1486406146926…`, `1512917774080…`, `1600210492486…`, `1600566753086…`, `1600585154526…`, `1600607687644…`, `1600607687920…`, `1600607687939…`, `1613490493576…`) | Landing hero, property cards, background | Hot-linked from `images.unsplash.com` | Unsplash | Unsplash Licence: commercial use allowed, no attribution required. Not allowed: selling unaltered copies, or building a similar or competing service. No model/property releases are given. | MEDIUM: keep a record of photographer + photo URL; **do not present stock homes as real listings** in production (misleading-advertising risk, plus DLD/RERA permit rules) |
| IMG-05 | `public/re/*.svg` (6) | Fallback illustrations | Written by hand in this repo (commit `5736bd6`) | **Original** (project-made) | Owned by the project (subject to IP-01) | COMPLIANT (provenance documented in git) |
| IMG-06 | `favicon.svg` | Browser tab | Simple hand-written SVG of the mascot face | Original (by Tapas15) | — | LOW |
| IMG-07 | 41 screenshots, 2 videos, deck media | `Docs/` | Captures of HelmUI itself; some frames include Unsplash photos and the map | Own work | Fine for internal use. If published, the Unsplash terms (IMG-04) and the OSM attribution apply to those frames. | LOW |

## 4. Icon, Font and Illustration Licence Report

| ID | Item | Licence (source) | Commercial | Modify | Redistribute | Attribution / notice | Status |
|---|---|---|---|---|---|---|---|
| FNT-01 | Plus Jakarta Sans (`@fontsource-variable`) | SIL OFL 1.1 (package licence) | Yes | Yes (rename if modified) | Yes, not sold on its own | Keep the OFL text with bundled font files | COMPLIANT once the notice is included (see LIC-02) |
| FNT-02 | DM Sans, DM Serif Display, Playfair Display | SIL OFL 1.1 (Google Fonts) | Yes | Yes | Yes | None needed when loaded from the CDN | COMPLIANT on licence; see PRV-06 (the CDN sends visitors' IP addresses to Google) |
| ICN-01 | lucide-react | ISC | Yes | Yes | Yes | Keep the notice | COMPLIANT once the notice is included |
| ILL-01 | Mascot (IMG-01), avatars (IMG-02) | see §3 | — | — | — | — | see §3 |

## 5. Source Code Licence Report

| ID | Finding | Evidence | Risk |
|---|---|---|---|
| SRC-01 | No `LICENSE` file; all `package.json` files are `"private": true` | `ls LICENSE*` found nothing | LOW: fine for proprietary software; add a proprietary copyright notice |
| SRC-02 | Authorship in git: "Tapas15" (human) and "Claude" (AI-assisted commits) | `git log` | UNVERIFIED: confirm the company owns the code. Get IP assignment from every human contributor. AI-assisted code may have limited copyright protection; the AI provider's terms assign outputs to the user. Lawyer to confirm. |
| SRC-03 | No evidence of copied Stack Overflow/GitHub code. Note: copies of copied code can't be detected fully without a code-similarity scan. | Manual review only | UNVERIFIED: run a scanner (e.g. ScanCode or FOSSA) before launch |
| SRC-04 | `kde-computer/` (Debian/KDE desktop setup scripts) | Config scripts only | LOW: KDE/Debian names used descriptively |

## 6. Dependency Licence Report (349 production packages, from installed licence files)

| Licence | Packages | Commercial SaaS | Obligation |
|---|---|---|---|
| MIT | 219 | ✅ | Keep the copyright notice in distributed builds |
| Apache-2.0 | 51 (+2 dual) | ✅ | Keep the licence and any NOTICE file when distributing |
| ISC | 33 | ✅ | Notice |
| BSD-3/BSD-2 | 28 | ✅ | Notice; no endorsement |
| BlueOak-1.0.0 | 5 (glob, minimatch, lru-cache…) | ✅ | Permissive |
| 0BSD, MIT-or-CC0, AFL-or-BSD, Python-2.0 (argparse) | 5 | ✅ | Permissive |
| **MIT OR GPL** (`machina`) | 1 | ✅ choose MIT | Record that MIT was chosen |
| **MPL-2.0** (`web-push`) | 1 | ✅ | Changes *to that package's files* must be shared. Used unmodified, so nothing to share. |
| **LGPL-3.0+** (`@img/sharp-libvips-*`) | 2 | ✅ | Dynamically linked prebuilt library. For a server-only SaaS, nothing is distributed. If the binary ships in the desktop/mobile apps: include the LGPL text, allow relinking, and give the source offer. |
| **LGPL-2.1+** (`@livekit/av-linux-x64`) | 1 | ✅ | Same as above |
| **OFL-1.1** (font) | 1 | ✅ | see FNT-01 |
| **Apache-2.0 + LiveKit Model Licence** (`@livekit/local-inference`) | 1 | ⚠️ conditional | **Proprietary model:** "may use these LiveKit models freely but can only use them together with the LiveKit Agents framework". HelmUI uses it through `@livekit/agents`, which meets the condition today. Never extract or reuse the model elsewhere. |
| GPL-only / AGPL / SSPL / BUSL / unknown | **0** | — | — |

| ID | Finding | Risk |
|---|---|---|
| LIC-01 | LiveKit Model Licence condition (above) | MEDIUM: document it; lawyer to read the full `MODEL_LICENSE` |
| LIC-02 | **No third-party notices file** (NOTICE / THIRD_PARTY_LICENSES) for builds that are distributed: the desktop (Tauri), mobile and PWA bundles | MEDIUM: generate one at build time (`pnpm licenses list`) |
| LIC-03 | PaddleOCR / PaddlePaddle (Apache-2.0) in the optional `infra/paddleocr-vl` container; model weights are downloaded at runtime | UNVERIFIED: check the PaddleOCR-VL model-weights licence before commercial use |
| LIC-04 | Vulnerable or abandoned packages: not run in this audit | UNVERIFIED: run `pnpm audit --prod` |

## 7. Trademark and Brand Risk Report

| ID | Mark | Finding | Risk |
|---|---|---|---|
| TM-01 | **"Helm" / "HelmUI"** | "Helm" is the name of the widely used Kubernetes package manager, a project of the CNCF (Linux Foundation), in the same broad software field. "Helm" is also used by other companies. **No trademark database search was done** (needed: UAE Ministry of Economy, WIPO Global Brand Database, India IP Office, USPTO/EUIPO), and a free domain name is **not** proof that a mark is free. | HIGH (unverified conflict): get professional trademark clearance in software and real-estate-services classes before launch. Consider a more distinctive name. |
| TM-02 | Third-party names: Property Finder, Bayut, Dubizzle, WhatsApp, Telegram, Google, HubSpot, Salesforce, Zoho, DLD/RERA, Trakheesi | Used as plain text to describe integrations (nominative use). No third-party logos found. | LOW: keep to text; don't imply partnership or endorsement |
| TM-03 | Mascot (capybara) | AI-generated (IMG-01); a weak basis for an exclusive mark | MEDIUM: if it will be a registered logo, commission a human-designed version with an IP assignment |
| TM-04 | Tagline "A calmer way to manage real estate work" / "A considered workspace for real estate" | Descriptive; no conflict search done | UNVERIFIED |
| TM-05 | Trade dress | Layouts are common dashboard/chat patterns (sidebar, cards, chat composer). Nothing distinctive from a specific competitor was found. Similarity alone is not infringement. | LOW |

## 8. AI Model and Dataset Licence Report

| ID | Model / service | Use | Finding | Risk |
|---|---|---|---|---|
| AI-01 | **Kilo AI Gateway, `kilo-auto/free`** (primary LLM) | Lead chat, replies, qualification. This **includes client names, phone numbers, budgets and messages.** | Secondary sources report that Kilo's free/auto routes "may route requests to providers that log prompts and outputs and use them to improve their services", and advise against sending personal data. Kilo's own privacy page was not read directly. | **HIGH:** move production to a paid route with zero data retention and no training on your data, and sign a data processing agreement (DPA). Name the provider in the privacy notice. |
| AI-02 | Groq: `openai/gpt-oss-120b` (fallback LLM) + `whisper-large-v3-turbo` (speech-to-text) | Fallback; voice notes | Model weights: gpt-oss is Apache-2.0, Whisper is MIT (open weights). Groq's data/retention terms were not checked here. | UNVERIFIED: confirm Groq's DPA and retention; note that voice is personal data |
| AI-03 | OpenAI (optional, `gpt-4o-mini`), image generation (IMG-01) | Optional LLM | OpenAI terms assign output to the user; API data is not used for training by default (check the current terms) | LOW / UNVERIFIED |
| AI-04 | LiveKit Agents + turn-detector model | Live voice agent | See LIC-01 | MEDIUM |
| AI-05 | AI-generated text sent to clients | Replies, outreach | **COMPLIANT (technical):** every outbound message carries "Sent by Helm, an AI assistant, on behalf of {agent}. Reply STOP to opt out." (`re-lead-tools.ts:18`). AI calls open with "this is Helm, an AI assistant…" (`:736`). Risky actions need approval. | — |
| AI-06 | AI outputs are not automatically copyright-free | Generated marketing copy and listings may still repeat third-party text | MEDIUM: a human reviews before publishing listings (also a DLD/RERA advertising-permit duty) |
| AI-07 | Training on customer data | HelmUI itself trains no models; its "self-improvement" stores rules and memories in its own database | COMPLIANT (technical); disclose it in the privacy notice |

## 9. Privacy and Data Protection Report

**Personal data collected (from code):**
- **Leads/clients:** name, phone, email, budget, preferences, messages, voice notes and transcripts, call records, consent state.
- **Users:** Google sign-in profile, demo sessions.
- **Feedback:** name, email, optional phone, message, optional screenshot (may itself contain personal data).
- **Channels:** Telegram/WhatsApp/SMS messages.
- **Mail and calendar** through Composio.

**Where it is stored:** Postgres plus local file storage, then the processors listed in §8.

| ID | Requirement | Evidence | Status / risk |
|---|---|---|---|
| PRV-01 | Privacy policy, terms, cookie notice | `grep` for privacy policy / terms / cookie in `apps/web/src`: **no matches** | **HIGH: missing.** Needs a privacy notice (controller identity, purposes, legal basis, processors, transfers, retention, rights), terms of service, a client-facing notice for leads, and a refund/cancellation policy if subscriptions are sold. |
| PRV-02 | Testimonial publication consent | `Feedback.tsx:35` `useState(true)`: **"You may show this as a testimonial with my name" is pre-ticked** | **MEDIUM-HIGH:** a pre-ticked box is generally not valid consent (GDPR, UAE PDPL and India DPDP all require a clear affirmative act). Default it to unticked. The server default is already `false` (`feedback.ts:42`). |
| PRV-03 | Lead consent and opt-out | Consent stored per lead; STOP / "do not call" honoured (`re-lead-tools.ts:718`); outreach is consent-gated with a 30-day rule, cap and kill switch | COMPLIANT (technical). The legal basis for imported lists (N21) still needs documented proof of consent. |
| PRV-04 | Retention | Generated/agent data purged after `DATA_RETENTION_DAYS` (default 7) across 33 tables (`data-retention.ts`). **Leads, feedback and feedback screenshots have no retention period.** | MEDIUM: set a retention period for each data type and publish it |
| PRV-05 | Deletion / data-subject rights | Lead delete exists (`re-leads.ts:289`); **no delete for feedback** (only PATCH); no self-service export or delete for users | MEDIUM: add feedback deletion and a documented process for access/deletion requests |
| PRV-06 | Third-party embeds / transfers | Google Fonts loaded from Google's servers (visitor IP goes to Google; a German court ruled this unlawful without consent under GDPR, LG München I, 3 O 17493/20, 2022); Unsplash hotlinks (IP to Unsplash); processors in the US/other countries | LOW (UAE) / MEDIUM (if EU users): self-host the fonts; record the cross-border transfers |
| PRV-07 | Analytics / trackers | None found (no gtag, Pixel, PostHog…). localStorage holds UI preferences only (6 keys). | COMPLIANT (technical): there are no non-essential cookies, so no cookie banner is required *today*. Keep it that way, or add consent first. |
| PRV-08 | Call recording | AI calls and live voice | UNVERIFIED: UAE telemarketing rules require recording marketing calls and saying so at the start. Check the call scripts announce recording. |
| PRV-09 | Sensitive data | KYC/AML workflow (N14) handles passport/ID documents | MEDIUM: ID documents need stronger access control and a retention period; check `files` access rules and the 7-day purge interaction |
| PRV-10 | Children | Not targeted; no age gate | LOW: state "not for under-18s" in the terms |
| PRV-11 | Breach response | No incident-response document found | MEDIUM: write a breach procedure (who decides, notification timelines per law) |
| PRV-12 | Automated decisions | Lead score and priority are automated but explainable (reasons listed); humans can override | LOW: disclose that scoring exists |

## 10. Website and Accessibility Compliance Report

| ID | Item | Evidence | Status |
|---|---|---|---|
| WEB-01 | Alt text | 22/22 `<img>` tags have `alt` | COMPLIANT (alt attribute present; quality not reviewed) |
| WEB-02 | WCAG (contrast, keyboard, screen readers) | No axe/Lighthouse run in this audit | UNVERIFIED: run axe-core and keyboard-only tests |
| WEB-03 | Fake reviews / testimonials | Testimonials come only from real signed-in users (judges are blocked: `testimonial_users_only`); none are shown publicly yet | COMPLIANT (technical). Before publishing any: real consent (PRV-02) and no editing that changes meaning. |
| WEB-04 | Marketing claims | Landing copy is descriptive with no performance numbers | LOW. The pitch deck was not reviewed claim by claim (UNVERIFIED); any figures there need evidence. |
| WEB-05 | Business identity / contact | Landing shows "© 2026 HelmUI" only; no company name, address, licence number or contact | MEDIUM at launch: UAE e-commerce and consumer rules expect the trader's identity and contact details |
| WEB-06 | Pricing / refunds | No pricing shown | N/A now; required when selling |
| WEB-07 | Demo data | `mockData.ts` uses the real "Monterey Bay Aquarium" site as an example | LOW: replace with a fictional example |
| WEB-08 | Map attribution | Default "© OpenStreetMap contributors" shown when tiles are on | COMPLIANT on attribution. The OSM public tile server's usage policy disallows heavy commercial use, so use a commercial tile provider in production (LOW). |

## 11. Jurisdictional Compliance Report

Which laws apply depends on facts the repository doesn't show (where the company is established, where users and clients are, whether the company is in DIFC or ADGM). Assumed: a Dubai real-estate SaaS with UAE clients.

| Jurisdiction | Law | Applies? | Notes |
|---|---|---|---|
| UAE (onshore) | **PDPL**, Federal Decree-Law 45/2021 | Likely yes | In force since Jan 2022. Secondary sources report that the **executive regulations are still unissued** as of Dec 2026, so the compliance clock has not started. Confirm on uaelegislation.gov.ae. Design for it now. |
| UAE | **Telemarketing: Cabinet Resolutions 56 & 57 of 2024** | **Yes** for marketing calls/messages | 09:00–18:00 calling window; the Do-Not-Call Registry (DNCR) must be checked; calls recorded and announced; prior approval; local numbers; fines of about AED 10k–150k. **The code's default window is 08:00–21:00 (`re-leads.ts:305`), and there is no DNCR check (finding REG-01, HIGH).** |
| UAE | Federal Decree-Law 38/2021 (copyright), 36/2021 (trademarks) | Yes | See §3 and §7 |
| UAE | Consumer protection (Federal Law 15/2020) and e-commerce (Federal Decree-Law 14/2023) | When selling to consumers | Trader identity, clear pricing, terms |
| Dubai | DLD/RERA advertising rules (Trakheesi permit) | Yes, for listings and ads | The app keeps permit references; never publish listings without a permit. Stock photos must not be presented as the property. |
| DIFC / ADGM | DIFC DP Law 2020 / ADGM DP Regulations 2021 | Only if the company or its clients are in those free zones | Stricter, GDPR-like rules |
| India | **DPDP Act 2023 + DPDP Rules 2025** | If Indian users/clients' data is processed, or the operator is in India | Rules notified 13/14 Nov 2025; consent-manager rule from Nov 2026; **main duties (notice, consent, breach reporting) from 13 May 2027** (secondary sources; confirm in the Gazette). Also the IT Act 2000, Copyright Act 1957, Trade Marks Act 1999. |
| EU / UK | GDPR / UK GDPR | Only if EU/UK people are targeted or monitored (e.g. overseas buyers, judges) | Fonts/IP issue (PRV-06), transfers, DPAs |
| US (California) | CCPA/CPRA | Unlikely (revenue and volume thresholds) | — |

## 12. Security-Related Legal Risk Report

| ID | Finding | Evidence | Risk |
|---|---|---|---|
| SEC-01 | Secrets in the repo | Pattern scan of all tracked files **and all git history**: 0 hits; `.env` is git-ignored; only `.env.example` files are tracked | COMPLIANT (within the scan patterns) |
| SEC-02 | Code loaded at runtime from a CDN without integrity check | `import('https://esm.sh/heic2any@0.0.4')` (`AgentScreens.tsx:282`) | MEDIUM: a compromise of the CDN would run code next to users' data. Bundle the package from npm instead. |
| SEC-03 | Admin access to feedback personal data | A single shared header key (`FEEDBACK_ADMIN_KEY`); no per-person audit of who viewed it | MEDIUM: use role-based admin plus an access log |
| SEC-04 | Audit logs for automated actions | Approval audits and action records exist; RE audit retention is separate (`RE_AUDIT_RETENTION_DAYS`) | COMPLIANT (technical) |
| SEC-05 | Demo login in production | Off unless `ALLOW_DEMO_LOGIN=true`; demo users share accounts, so judges see each other's data | LOW: keep it off in production, or isolate demo data |
| SEC-06 | Backups / incident response | Not documented | MEDIUM (see PRV-11) |
| SEC-07 | Dependency vulnerabilities | Not scanned | UNVERIFIED |

---

## 13. Remediation Priority Plan

**Before any real client data (now):**
1. **AI-01:** switch the primary LLM away from `kilo-auto/free` to a paid route with zero data retention and no training on your data; sign DPAs (Kilo or the provider, Groq, Composio, LiveKit, Twilio, Meta). *Technical + contract.*
2. **REG-01:** limit marketing calls and messages to 09:00–18:00 UAE time by default, add a DNCR check before calls, and announce recording. *Technical; lawyer to confirm the scope (service vs marketing messages).*
3. **PRV-02:** default the testimonial consent box to unticked. *One-line fix.*
4. **PRV-01:** publish a privacy notice, terms of service and a client-facing data notice. *Lawyer drafts; app links to them.*

**Before commercial launch:**
5. **TM-01:** trademark clearance for "Helm/HelmUI" (UAE, India, WIPO, plus the US/EU if marketed there). *Lawyer.*
6. **IMG-02, IMG-03:** replace the three avatars with own or licensed images; delete the unused `login-bg.jpg`.
7. **IMG-04:** keep a record of each Unsplash photo (URL + photographer), or self-host licensed photos; never use stock photos as real listings.
8. **LIC-02:** generate THIRD_PARTY_LICENSES at build time, including the LGPL notices for the desktop and mobile builds.
9. **PRV-04, PRV-05, PRV-11:** set retention periods for leads, feedback and ID documents; add feedback deletion; write a breach procedure.
10. **SEC-02, PRV-06:** bundle heic2any and self-host the fonts.
11. **WEB-05:** show the company name, licence and contact details.
12. **SRC-02, TM-03:** IP assignment from contributors; a human-designed logo if the mascot will be registered.

**Verification before sign-off:** run `pnpm audit --prod`, a ScanCode/FOSSA similarity scan, and axe accessibility tests; the lawyer reviews the LiveKit `MODEL_LICENSE`, the Kilo/Groq terms and the PDPL status.

### Matters for a qualified lawyer
- TM-01 clearance;
- PDPL / DIFC / DPDP applicability and the legal basis for each data type;
- the scope of the telemarketing rules for WhatsApp/SMS and AI calls;
- AI-assisted code and image ownership (SRC-02, IMG-01);
- the LiveKit model licence;
- the processor DPAs;
- drafting the privacy notice and terms.

---

## Final Master Table

| ID | Asset / Issue | Location | Evidence | Risk | Required action | Status |
|---|---|---|---|---|---|---|
| AI-01 | Client PII to a free AI route that may log/train | `apps/api/.env` (LLM host api.kilo.ai, model `kilo-auto/free`) | Config; secondary reports on Kilo free routes | HIGH | Paid zero-retention route + DPA | Partly fixed (Groq + free-route warning); ZDR toggle + DPA open |
| PRV-01 | No privacy policy / terms / notices | `apps/web/src` | grep: 0 matches | HIGH | Draft and link the policies | Open |
| REG-01 | Calling window 08–21 vs legal 09–18; no DNCR check | `routes/re-leads.ts:305` | Code; Cabinet Res. 56/2024 | HIGH | Default 09–18, DNCR check, recording notice | Partly fixed (default 09–18); DNCR + recording notice open |
| TM-01 | "Helm/HelmUI" not cleared | Brand | CNCF "Helm" project; no database search | HIGH (unverified) | Professional clearance | Open |
| PRV-02 | Pre-ticked testimonial consent | `Feedback.tsx:35` | `useState(true)` | MEDIUM-HIGH | Default to false | Fixed |
| IMG-01 | AI-generated mascot used as the app icon | `public/capybara.png`, icons | C2PA: OpenAI gpt-image | MEDIUM | Accept with documentation, or human redesign | Open |
| IMG-02 | Avatars with unknown origin | `public/avatar-*` | No metadata/licence | UNVERIFIED | Replace or prove the licence | Open |
| IMG-03 | Unused downloaded image | `public/login-bg.jpg` | Not referenced; template screenshot | LOW | Delete | Fixed (deleted) |
| IMG-04 | 9 Unsplash photos, no record | `Landing.tsx`, `Workspace.tsx`, `styles.css` | Hotlinks | MEDIUM | Record sources; no fake listings | Open |
| LIC-01 | LiveKit proprietary model condition | `@livekit/local-inference` | `MODEL_LICENSE` | MEDIUM | Use only with LiveKit Agents; lawyer review | Open |
| LIC-02 | No third-party notices file | repo root / builds | none found | MEDIUM | Generate at build | Open |
| LIC-03 | PaddleOCR-VL model-weights licence | `infra/paddleocr-vl` | weights downloaded at runtime | UNVERIFIED | Check the licence | Open |
| SEC-02 | Runtime CDN code without integrity check | `AgentScreens.tsx:282` | esm.sh import | MEDIUM | Bundle from npm | Fixed (bundled) |
| SEC-03 | Shared admin key for feedback PII | `routes/feedback.ts` | header key | MEDIUM | Roles + access log | Open |
| PRV-04/05 | No retention/deletion for leads, feedback, screenshots | `data-retention.ts`, `feedback.ts` | Tables not listed; no DELETE | MEDIUM | Retention periods + delete | Open |
| PRV-06 | Google Fonts + Unsplash send visitor IPs | `index.html`, CSS | CDN links | LOW/MEDIUM (EU) | Self-host | Open |
| PRV-08 | Call-recording notice | AI call scripts | not found | UNVERIFIED | Add the announcement | Open |
| PRV-09 | KYC ID documents | N14 workflow, `files` | — | MEDIUM | Access control + retention | Open |
| PRV-11 / SEC-06 | No breach/backup procedure | Docs | none found | MEDIUM | Write it | Open |
| SRC-02 | Code ownership (human + AI-assisted) | git history | authors Tapas15, Claude | UNVERIFIED | IP assignment; lawyer view | Open |
| LIC-04 / SEC-07 | Vulnerability scan not run | deps | — | UNVERIFIED | `pnpm audit --prod` | Open |
| WEB-02 | WCAG not tested | web | — | UNVERIFIED | axe + keyboard test | Open |
| WEB-05 | No business identity/contact | Landing | footer only "© 2026 HelmUI" | MEDIUM (at launch) | Add details | Open |
| WEB-07 | Real organisation in mock data | `mockData.ts` | Monterey Bay Aquarium URL | LOW | Fictional example | Open |
| WEB-08 | OSM tile usage policy | `env.ts:84` | default attribution | LOW | Commercial tile provider | Open |
| TM-02 | Portal/platform names | integrations text | text only, no logos | LOW | Keep nominative | Monitor |
| AI-05 | AI disclosure + STOP on outbound | `re-lead-tools.ts:18,736` | code | COMPLIANT | — | Verified |
| PRV-03 | Consent + opt-out honoured | `re-lead-tools.ts:718` | code + tests | COMPLIANT (technical) | Proof of consent for imported lists | Verified |
| PRV-07 | No trackers / non-essential cookies | `apps/web` | grep: none | COMPLIANT (today) | Keep or add consent first | Verified |
| SEC-01 | No secrets in repo/history | whole repo | pattern scan | COMPLIANT | — | Verified |
| DEP-ALL | 349 deps, no GPL/AGPL-only | node_modules | `pnpm licenses` | COMPLIANT for SaaS | Notices for distributed apps (LIC-02) | Verified |

---

### Sources
- Unsplash Licence: https://unsplash.com/license · Terms: https://unsplash.com/terms · Releases & trademarks: https://help.unsplash.com/articles/2612329-releases-and-trademarks
- Kilo free-model data handling (secondary, to be confirmed against kilo.ai/privacy): https://vibecoding.app/blog/kilo-code-free-models · https://www.pryv.ai/ai-tools/kilo-code · https://kilo.ai/eu
- UAE PDPL status (secondary): https://business-ciso.com/blog/uae-pdpl-executive-regulations-status · https://itsecnow.com/post/uae-pdpl-in-2026-the-executive-regulations-still-arent-issued-heres-what-applies-today · official portal: https://uaelegislation.gov.ae
- UAE telemarketing, Cabinet Resolutions 56/57 of 2024: https://uaelegislation.gov.ae/en/legislations/2523/download · https://www.clydeco.com/en/insights/2024/07/uae-tightens-telemarketing-regulations-what-you-ne · https://www.tamimi.com/news/new-uae-telemarketing-regulations-what-you-need-to-know/
- India DPDP Rules 2025: https://static.pib.gov.in/WriteReadData/specificdocs/documents/2025/nov/doc20251117695301.pdf · https://www.azbpartners.com/bank/update-indias-digital-personal-data-protection-framework-comes-into-effect/
- Helm (CNCF): https://www.cncf.io/announcements/2020/04/30/cloud-native-computing-foundation-announces-helm-graduation/ · https://helm.sh/
- LiveKit Model Licence: `node_modules/@livekit/local-inference/MODEL_LICENSE` (installed copy)
- SIL OFL 1.1: https://openfontlicense.org
