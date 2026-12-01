import crypto from "node:crypto";

export function verifyMetaSignature(rawBody: string, signatureHeader: string | null, appSecret?: string): boolean {
  if (!appSecret) {
    return false;
  }

  if (!signatureHeader?.startsWith("sha256=")) {
    return false;
  }

  const expected = `sha256=${crypto.createHmac("sha256", appSecret).update(rawBody).digest("hex")}`;
  const actual = signatureHeader;

  if (expected.length !== actual.length) {
    return false;
  }

  return crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(actual));
}
