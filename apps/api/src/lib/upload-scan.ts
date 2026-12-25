// Checks every upload before it is stored: no programs, content matches the stated type, and a ClamAV scan when CLAMAV_HOST is set.
import net from "node:net";
import { env } from "../config/env.js";
import { AppError } from "../middleware/errors.js";

const starts = (b: Buffer, ...sigs: string[]) => sigs.some((s) => b.subarray(0, s.length).toString("latin1") === s);
const zip = (b: Buffer) => starts(b, "PK\x03\x04");
const LOOKS_LIKE: Record<string, (b: Buffer) => boolean> = {
  "application/pdf": (b) => b.subarray(0, 1024).includes("%PDF-"),
  "image/png": (b) => starts(b, "\x89PNG"),
  "image/jpeg": (b) => starts(b, "\xff\xd8\xff"),
  "image/gif": (b) => starts(b, "GIF8"),
  "image/bmp": (b) => starts(b, "BM"),
  "image/tiff": (b) => starts(b, "II*\0", "MM\0*"),
  "image/webp": (b) => starts(b, "RIFF") && b.subarray(8, 12).toString("latin1") === "WEBP",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document": zip,
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet": zip,
};
const reject = (message: string) => new AppError({ code: "file_rejected", message, status: 415, retryable: false });
const scanDown = () => new AppError({ code: "scan_unavailable", message: "The virus scanner is not answering. Try the upload again in a few minutes.", status: 503, retryable: true });

/** clamd INSTREAM: 4-byte length + data, then a zero length; the answer is "stream: OK" or "stream: <name> FOUND". */
function clamScan(buf: Buffer, host: string, port: number): Promise<string> {
  return new Promise((ok, bad) => {
    let out = ""; const s = net.connect({ host, port });
    s.setTimeout(30_000, () => s.destroy(new Error("timeout")));
    s.on("data", (d) => { out += d; }).on("error", bad).on("close", () => ok(out.replace(/\0/g, "").trim()));
    const len = Buffer.alloc(4); len.writeUInt32BE(buf.length);
    s.write("zINSTREAM\0"); if (buf.length) { s.write(len); s.write(buf); } s.write(Buffer.alloc(4));
  });
}

export async function checkUpload(mimeType: string, buf: Buffer): Promise<void> {
  if (starts(buf, "MZ", "\x7fELF", "\xcf\xfa\xed\xfe", "\xca\xfe\xba\xbe")) throw reject("Programs cannot be uploaded");
  if (LOOKS_LIKE[mimeType] && !LOOKS_LIKE[mimeType](buf)) throw reject("The file content does not match its type. Save it again as PDF, image, Word, Excel or text and retry.");
  if (!env.CLAMAV_HOST) return;
  const [host, port] = env.CLAMAV_HOST.split(":");
  const answer = await clamScan(buf, host, Number(port) || 3310).catch(() => { throw scanDown(); }); // no scan = no upload
  if (answer.endsWith("FOUND")) throw reject("A virus was found in this file, so it was not saved");
  if (!answer.endsWith("OK")) throw scanDown();
}
