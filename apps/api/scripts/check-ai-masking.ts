// Self-check: tax IDs and client names never leave in a prompt and come back in the answer. Run from apps/api: pnpm exec tsx scripts/check-ai-masking.ts
import assert from "node:assert/strict";
import { maskIds } from "../src/lib/ai.js";

const img = "data:image/png;base64,AA/ABCDE1234F/+";
const facts = JSON.stringify({ client: 'M/s "Asha" & Co. (P)', pan: "ABCDE1234F", gstin: "27ABCDE1234F1Z5", aadhaar: "2345 6789 0123", amount: 1850000 });
const m = maskIds([{ role: "user", content: `${facts} M/S "ASHA" & CO. (P)` }, { role: "user", content: [{ type: "image_url", image_url: { url: img } }] }], ['M/s "Asha" & Co. (P)', "", null]);
const sent = JSON.stringify(m.messages[0]);
for (const secret of ["Asha", "ASHA", "ABCDE1234F", "2345 6789"]) assert.ok(!sent.includes(secret), `${secret} must not be sent`);
assert.ok(sent.includes("1850000"));
assert.equal(m.messages[1].content[0].image_url.url, img);
assert.equal(m.restore(m.messages)[0].content, `${facts} M/S "ASHA" & CO. (P)`);
assert.equal(m.restore([{ message: { tool_calls: [{ function: { arguments: '{"x":"[PAN-9]"}' } }] } }])[0].message.tool_calls[0].function.arguments, '{"x":"[PAN-9]"}');
console.log("PASS masking: PAN, GSTIN, Aadhaar and client name hidden from the provider and restored"); process.exit(0);
