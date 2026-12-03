import "server-only";
import { cache } from "react";
import { cookies } from "next/headers";
import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { db } from "./db";
import { getCurrentUser } from "./auth";

/**
 * Guest shopping: buying never needs an account.
 *
 * A visitor who adds a lot to the cart without signing in gets a lightweight GUEST customer record and a signed
 * `pp_guest` cookie that points to it. The cart, checkout and the order page then work as for a signed-in buyer.
 * Guests are never "signed in": getCurrentUser() ignores them, so the header, account pages and admin stay closed.
 *
 * At checkout the guest enters an email. If no one uses it yet, the guest record takes it (so order emails reach
 * them); if a customer already has it, the order is filed under that customer. After ordering, the guest can
 * create an account by setting a password (see claimGuestAccount), or later through "Forgot password".
 */
export const GUEST_COOKIE = "pp_guest";
export const GUEST_ROLE = "GUEST";
const GUEST_DOMAIN = "@guest.invalid";
const MAX_AGE = 60 * 60 * 24 * 30; // 30 days

/** A guest record that hasn't checked out yet has a placeholder email such as guest-…@guest.invalid. */
export const isPlaceholderEmail = (email: string) => email.endsWith(GUEST_DOMAIN);
/** Prisma filter that hides guest records that never checked out (abandoned carts). */
export const NOT_PLACEHOLDER = { email: { not: { endsWith: GUEST_DOMAIN } } } as const;

function sign(id: string) {
  const secret = process.env.AUTH_SECRET;
  if (!secret) throw new Error("AUTH_SECRET is not set");
  return createHmac("sha256", secret).update(`guest:${id}`).digest("base64url");
}

function readToken(raw: string | undefined): string | null {
  if (!raw) return null;
  const dot = raw.lastIndexOf(".");
  if (dot < 1) return null;
  const id = raw.slice(0, dot);
  const a = Buffer.from(raw.slice(dot + 1));
  const b = Buffer.from(sign(id));
  return a.length === b.length && timingSafeEqual(a, b) ? id : null;
}

const cookieOptions = {
  httpOnly: true,
  sameSite: "lax" as const,
  secure: process.env.NODE_ENV === "production",
  path: "/",
  maxAge: MAX_AGE,
};

/** The guest record behind this browser's guest cookie, or null (cached per request). */
export const getGuestUser = cache(async () => {
  const id = readToken((await cookies()).get(GUEST_COOKIE)?.value);
  if (!id) return null;
  const user = await db.user.findUnique({ where: { id } });
  return user?.role === GUEST_ROLE ? user : null;
});

/** Whoever is shopping: the signed-in user, else this browser's guest record, else null. */
export async function getShopper() {
  const user = await getCurrentUser();
  if (user) return { user, isGuest: false as const };
  const guest = await getGuestUser();
  return guest ? { user: guest, isGuest: true as const } : null;
}

/** Points this browser at a guest record (server actions and route handlers only). */
export async function setGuestCookie(id: string) {
  (await cookies()).set(GUEST_COOKIE, `${id}.${sign(id)}`, cookieOptions);
}

/** A new guest record. It can't sign in: its password is random and login rejects the GUEST role. */
export async function createGuestRecord(data: { email?: string; name?: string; phone?: string | null } = {}) {
  const tag = randomBytes(9).toString("hex");
  return db.user.create({
    data: {
      role: GUEST_ROLE,
      email: data.email ?? `guest-${tag}${GUEST_DOMAIN}`,
      name: data.name || "Guest",
      phone: data.phone || null,
      passwordHash: `!guest:${randomBytes(24).toString("hex")}`,
    },
  });
}

/** The shopper for a cart action: the signed-in user, or a guest record (created and remembered on first use). */
export async function ensureShopper() {
  const shopper = await getShopper();
  if (shopper) return shopper;
  const guest = await createGuestRecord();
  await setGuestCookie(guest.id);
  return { user: guest, isGuest: true as const };
}

/**
 * After sign-in or sign-up: moves this browser's guest cart into the account and forgets the guest cookie.
 * A guest record with no orders is removed (it only held the cart).
 */
export async function adoptGuestCart(userId: string) {
  const store = await cookies();
  const guestId = readToken(store.get(GUEST_COOKIE)?.value);
  store.delete(GUEST_COOKIE);
  if (!guestId || guestId === userId) return;
  try {
    const guest = await db.user.findUnique({ where: { id: guestId }, select: { role: true, cartItems: true, _count: { select: { orders: true } } } });
    if (guest?.role !== GUEST_ROLE) return;
    for (const item of guest.cartItems) {
      await db.cartItem.upsert({
        where: { userId_lotId: { userId, lotId: item.lotId } },
        create: { userId, lotId: item.lotId, quantity: item.quantity },
        update: {},
      });
    }
    if (guest._count.orders === 0) await db.user.delete({ where: { id: guestId } });
    else await db.cartItem.deleteMany({ where: { userId: guestId } });
  } catch {
    console.warn("The guest cart could not be moved to the account.");
  }
}
