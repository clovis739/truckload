import { createHmac, timingSafeEqual } from "node:crypto";

/**
 * Private order links. Guests have no account, so their order page is opened with `?k=<key>`: an HMAC of the
 * order id signed with AUTH_SECRET. The key is in the redirect after checkout and in every customer email, and it
 * only opens that one order (view, and cancel while it is still pending).
 */
export function orderAccessKey(orderId: string): string {
  const secret = process.env.AUTH_SECRET;
  if (!secret) throw new Error("AUTH_SECRET is not set");
  return createHmac("sha256", secret).update(`order:${orderId}`).digest("base64url").slice(0, 32);
}

export function validOrderKey(orderId: string, key: string | null | undefined): boolean {
  if (!key || key.length !== 32) return false;
  const a = Buffer.from(orderAccessKey(orderId));
  const b = Buffer.from(key);
  return a.length === b.length && timingSafeEqual(a, b);
}

/** `/orders/<id>?k=<key>` (add a locale prefix or site origin in front as needed). */
export function orderPath(orderId: string, extra = ""): string {
  return `/orders/${encodeURIComponent(orderId)}?k=${orderAccessKey(orderId)}${extra}`;
}
