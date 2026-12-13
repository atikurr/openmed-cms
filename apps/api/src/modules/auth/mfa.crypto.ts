import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";

import { Secret, TOTP } from "otpauth";

import { hashPassword, verifyPassword } from "./password.js";

type Envelope = {
  algorithm: string;
  keyVersion: number;
  ciphertext: string;
  nonce: string;
  tag: string;
};

export function mfaVault(key: Buffer, version: number) {
  if (
    !Buffer.isBuffer(key) ||
    key.length !== 32 ||
    !Number.isSafeInteger(version) ||
    version < 1
  )
    throw new Error("Invalid MFA configuration");
  const material = Buffer.from(key);
  const binding = (user: string) =>
    Buffer.from("openmed:totp:" + version + ":" + user);

  function enroll(user: string) {
    const secret = new Secret({ size: 20 });
    const nonce = randomBytes(12);
    const cipher = createCipheriv("aes-256-gcm", material, nonce);
    cipher.setAAD(binding(user));
    const bytes = Buffer.concat([
      cipher.update(Buffer.from(secret.buffer)),
      cipher.final(),
    ]);
    const encrypted = {
      algorithm: "AES-256-GCM",
      keyVersion: version,
      ciphertext: bytes.toString("base64url"),
      nonce: nonce.toString("base64url"),
      tag: cipher.getAuthTag().toString("base64url"),
    };
    return { encrypted, secret: secret.base32 };
  }

  function check(user: string, encrypted: Envelope, code: string, now: number) {
    if (
      !/^\d{6}$/.test(code) ||
      encrypted.keyVersion !== version ||
      encrypted.algorithm !== "AES-256-GCM"
    )
      return null;
    try {
      const decipher = createDecipheriv(
        "aes-256-gcm",
        material,
        Buffer.from(encrypted.nonce, "base64url"),
        { authTagLength: 16 },
      );
      decipher.setAAD(binding(user));
      decipher.setAuthTag(Buffer.from(encrypted.tag, "base64url"));
      const bytes = Buffer.concat([
        decipher.update(Buffer.from(encrypted.ciphertext, "base64url")),
        decipher.final(),
      ]);
      const totp = new TOTP({
        secret: Secret.fromHex(bytes.toString("hex")),
        digits: 6,
        period: 30,
        algorithm: "SHA1",
      });
      const delta = totp.validate({ token: code, timestamp: now, window: 1 });
      return delta === null ? null : Math.floor(now / 30000) + delta;
    } catch {
      return null;
    }
  }
  return { enroll, check };
}

export async function recoverySet() {
  const codes: string[] = [];
  const records: { codeHash: string }[] = [];
  // A public slot prefix selects a single expensive verification.
  for (let slot = 0; slot < 6; slot++) {
    const code = slot + "-" + randomBytes(20).toString("hex");
    codes.push(code);
    records.push({ codeHash: await hashPassword(code) });
  }
  return { codes, records };
}

export async function useRecovery(
  records: { codeHash: string; consumedAt?: Date | null }[],
  code: string,
) {
  if (!/^[0-5]-[a-f0-9]{40}$/.test(code)) return false;
  const entry = records[Number(code[0])];
  if (
    !entry ||
    entry.consumedAt ||
    !(await verifyPassword(entry.codeHash, code))
  )
    return false;
  entry.consumedAt = new Date();
  return true;
}
