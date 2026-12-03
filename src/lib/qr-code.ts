import { randomInt } from "node:crypto";

/** No 0/O, 1/I/L, so codes can be read aloud or typed from a sticker. */
export const QR_ALPHABET = "23456789ABCDEFGHJKMNPQRSTUVWXYZ";
export const QR_CODE_LENGTH = 8;
const VALID = new RegExp(`^[${QR_ALPHABET}]{${QR_CODE_LENGTH}}$`);

export function generateQrCode(): string {
  let out = "";
  for (let i = 0; i < QR_CODE_LENGTH; i++) out += QR_ALPHABET[randomInt(QR_ALPHABET.length)];
  return out;
}

export function normalizeQrCode(input: string): string | null {
  const c = input.trim().toUpperCase();
  return VALID.test(c) ? c : null;
}

export function qrUrl(code: string): string {
  const base = (process.env.APP_URL ?? "http://localhost:3000").replace(/\/+$/, "");
  return `${base}/q/${code}`;
}
