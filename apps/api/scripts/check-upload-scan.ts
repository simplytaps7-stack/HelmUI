// Self-check for upload checks and the ClamAV scan (against a stand-in server). Run from apps/api: pnpm exec tsx scripts/check-upload-scan.ts
import assert from "node:assert/strict";
import net from "node:net";
import { once } from "node:events";

// Speaks clamd INSTREAM; "EICAR" in the data counts as a virus, "WEIRD" gives an unexpected answer.
const clamd = net.createServer((s) => {
  let all = Buffer.alloc(0);
  s.on("data", (d: Buffer) => { all = Buffer.concat([all, d]);
    if (!all.subarray(-4).equals(Buffer.alloc(4))) return;
    assert.equal(all.subarray(0, 10).toString(), "zINSTREAM\0"); const n = all.readUInt32BE(10), body = all.subarray(14, 14 + n); assert.equal(all.length, n ? 14 + n + 4 : 14);
    s.end(body.includes("EICAR") ? "stream: Eicar-Test FOUND\0" : body.includes("WEIRD") ? "INSTREAM size limit exceeded. ERROR\0" : "stream: OK\0"); });
}).listen(0, "127.0.0.1");
await once(clamd, "listening");
process.env.CLAMAV_HOST = `127.0.0.1:${(clamd.address() as net.AddressInfo).port}`;
const { env } = await import("../src/config/env.js");
const { checkUpload } = await import("../src/lib/upload-scan.js");
const code = (c: string) => (e: any) => e?.code === c;
await checkUpload("text/plain", Buffer.from("Cash book")); await checkUpload("application/pdf", Buffer.from("%PDF-1.7 x")); await checkUpload("text/plain", Buffer.alloc(300_000, 65));
await assert.rejects(checkUpload("text/plain", Buffer.from("EICAR")), code("file_rejected"));
await assert.rejects(checkUpload("text/plain", Buffer.from("WEIRD")), code("scan_unavailable"));
clamd.close(); await assert.rejects(checkUpload("text/plain", Buffer.from("x")), code("scan_unavailable"), "no scanner, no upload");
env.CLAMAV_HOST = undefined; await checkUpload("text/plain", Buffer.from("EICAR"));
await assert.rejects(checkUpload("application/pdf", Buffer.from("<script>")), code("file_rejected"));
await assert.rejects(checkUpload("application/octet-stream", Buffer.from("MZ\x90")), code("file_rejected"));
console.log("PASS upload checks: viruses, programs and mislabelled files refused; no scan answer means no upload"); process.exit(0);
