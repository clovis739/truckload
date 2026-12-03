import { createHash, randomBytes } from "node:crypto";

export const resetTokenHash = (token: string) => createHash("sha256").update(token).digest("hex");

/** Only the raw token goes into the email/link; only its digest is stored in the database. */
export function newPasswordResetToken() {
  const token = randomBytes(32).toString("hex");
  return { token, tokenHash: resetTokenHash(token) };
}
