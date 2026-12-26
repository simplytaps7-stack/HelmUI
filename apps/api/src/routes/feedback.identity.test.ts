// Self-check for the profile-link identity: the saved Google page the share link lands on (the name is in the search query).
import { readFileSync } from "node:fs";
import { profileIdentity } from "./feedback.js";
const html = readFileSync(process.env.SHARE_HTML ?? "/dev/null", "utf8");
const ok = (c: boolean, m: string) => { console.log((c ? "PASS " : "FAIL ") + m); if (!c) process.exitCode = 1; };
ok(profileIdentity("https://www.google.com/search?q=DS+%26+ASSOCIATES&x=1", "<title>Google Search</title>") === "DS & ASSOCIATES", "search query gives the name");
ok(profileIdentity("https://www.google.com/x", "<title>Google Search</title>") === "", "a generic title gives nothing");
ok(profileIdentity("https://www.google.com/x", '<meta property="og:title" content="Arjun Rao - Google Search">') === "Arjun Rao", "og:title without the Google suffix");
ok(profileIdentity("https://www.google.com/search?q=DS+%26+ASSOCIATES", html) === "DS & ASSOCIATES", "the saved page gives the same name");
