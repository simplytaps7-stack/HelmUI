import { createHmac, timingSafeEqual } from "node:crypto";
import { ocrConfig } from "../config/env.js";

export type OcrArtifactTokenPayload = {
  v: 1;
  fileId: string;
  userId: string;
  sourceHash: string;
  sizeBytes: number;
  mimeType: string;
  ocrSubmissionId: string;
  exp: number;
};

function b64url(buf: Buffer | string): string {
  const b = Buffer.isBuffer(buf) ? buf : Buffer.from(buf, "utf8");
  return b.toString("base64").replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}
function unb64url(s: string): Buffer {
  const pad = s.length % 4 === 0 ? "" : "=".repeat(4 - (s.length % 4));
  return Buffer.from(s.replace(/-/g, "+").replace(/_/g, "/") + pad, "base64");
}
function canonical(p: OcrArtifactTokenPayload): string {
  return ["v1", p.fileId, p.userId, p.sourceHash, String(p.sizeBytes), p.mimeType, p.ocrSubmissionId, String(p.exp)].join("|");
}

export function mintOcrArtifactToken(args: Omit<OcrArtifactTokenPayload, "v" | "exp"> & { expiresInMs?: number }): { token: string; expiresAt: string } {
  const exp = Date.now() + (args.expiresInMs ?? ocrConfig.artifactTtlMs);
  const payload: OcrArtifactTokenPayload = { v: 1, fileId: args.fileId, userId: args.userId, sourceHash: args.sourceHash, sizeBytes: args.sizeBytes, mimeType: args.mimeType, ocrSubmissionId: args.ocrSubmissionId, exp };
  const payloadB64 = b64url(JSON.stringify(payload));
  const sig = b64url(createHmac("sha256", ocrConfig.artifactSecret).update(canonical(payload)).digest());
  return { token: `${payloadB64}.${sig}`, expiresAt: new Date(exp).toISOString() };
}

export function verifyOcrArtifactToken(token: string): OcrArtifactTokenPayload | null {
  try {
    const [payloadB64, sig] = String(token || "").split(".");
    if (!payloadB64 || !sig) return null;
    const payload = JSON.parse(unb64url(payloadB64).toString("utf8")) as OcrArtifactTokenPayload;
    if (!payload || payload.v !== 1) return null;
    if (!payload.fileId || !payload.userId || !payload.sourceHash || !payload.ocrSubmissionId) return null;
    if (!Number.isFinite(payload.exp) || payload.exp < Date.now()) return null;
    const expected = b64url(createHmac("sha256", ocrConfig.artifactSecret).update(canonical(payload)).digest());
    const a = Buffer.from(sig);
    const b = Buffer.from(expected);
    if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
    return payload;
  } catch {
    return null;
  }
}

export function buildInternalOcrArtifactUrl(token: string): string {
  // Containerized OCR needs a host-reachable URL (e.g. host.docker.internal),
  // while Windows-host Helm should keep localhost for local E2E.
  const base = (process.env.OCR_ARTIFACT_BASE_URL?.trim() || ocrConfig.internalBaseUrl).replace(/\/$/, "");
  return `${base}/internal/ocr/artifacts/${encodeURIComponent(token)}`;
}
