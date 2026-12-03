"use server";

import bcrypt from "bcryptjs";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { db } from "@/lib/db";
import { SESSION_COOKIE, sessionCookieOptions, signSession, passwordTag } from "@/lib/session";
import { passwordInput } from "@/lib/password-policy";
import { LIMITS, clientIp, rateLimit } from "@/lib/rateLimit";
import { sendWelcomeEmail } from "@/lib/status-email";
import { rememberRequestLocale } from "@/lib/user-locale";
import { findReferrer, newReferralCode } from "@/lib/referrals";
import { GUEST_COOKIE, GUEST_ROLE, adoptGuestCart, getGuestUser, isPlaceholderEmail } from "@/lib/guest";

export type FormState = { error?: string } | undefined;

function safeNext(next: FormDataEntryValue | null) {
  const n = typeof next === "string" ? next : "/";
  return n.startsWith("/") && !n.startsWith("//") && !/[\\\u0000-\u001f\u007f]/.test(n) ? n : "/";
}

async function startSession(user: { id: string; role: string; name: string; passwordHash: string }) {
  const token = await signSession({ userId: user.id, role: user.role, name: user.name, credentialTag: await passwordTag(user.passwordHash) });
  const store = await cookies();
  store.set(SESSION_COOKIE, token, sessionCookieOptions);
}

const registerSchema = z.object({
  name: z.string().trim().min(2, "Enter your name"),
  businessName: z.string().trim().min(2, "Enter your business name"),
  email: z.string().trim().toLowerCase().email("Enter a valid email"),
  password: passwordInput,
  businessType: z.string().trim().optional(),
  ref: z.string().trim().optional(),
});

export async function register(_: FormState, formData: FormData): Promise<FormState> {
  const rl = rateLimit(`register:${await clientIp()}`, LIMITS.register.max, LIMITS.register.windowMs);
  if (!rl.ok) return { error: rl.message };
  const parsed = registerSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const { name, businessName, email, password, businessType, ref } = parsed.data;

  const exists = await db.user.findUnique({ where: { email } });
  // A guest order used this email: setting a password through the emailed reset link proves it is theirs.
  if (exists?.role === GUEST_ROLE) return { error: "You've ordered with this email as a guest. Use Forgot password to set a password and open your account." };
  if (exists) return { error: "An account with that email already exists" };

  const user = await db.user.create({
    data: {
      name,
      role: "BUYER",
      businessName,
      email,
      businessType: businessType || null,
      referralCode: await newReferralCode(businessName || name),
      // Stored as the referrer's exact code, so links typed in any letter case still count.
      referredBy: (await findReferrer(ref))?.referralCode ?? null,
      passwordHash: await bcrypt.hash(password, 10),
    },
  });
  await startSession(user);
  await adoptGuestCart(user.id);
  await rememberRequestLocale(user.id);
  await sendWelcomeEmail(user);
  redirect(safeNext(formData.get("next")));
}

export async function login(_: FormState, formData: FormData): Promise<FormState> {
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const password = String(formData.get("password") ?? "");
  if (!passwordInput.safeParse(password).success) return { error: "Email or password is incorrect" };
  const rl = rateLimit(`login:${await clientIp()}:${email}`, LIMITS.login.max, LIMITS.login.windowMs);
  if (!rl.ok) return { error: rl.message };
  const user = await db.user.findUnique({ where: { email } });
  if (!user || user.role === GUEST_ROLE || !(await bcrypt.compare(password, user.passwordHash))) {
    return { error: "Email or password is incorrect" };
  }
  await startSession(user);
  await adoptGuestCart(user.id);
  await rememberRequestLocale(user.id);
  redirect(safeNext(formData.get("next")));
}

export async function logout() {
  const store = await cookies();
  store.delete(SESSION_COOKIE);
  redirect("/");
}

/**
 * Optional, after a guest order: "Create an account" with just a password. Only the browser that placed the order
 * (its guest cookie owns the order's customer record) can do this; anyone else uses Forgot password, which proves
 * they own the email.
 */
export async function claimGuestAccount(_: FormState, formData: FormData): Promise<FormState> {
  const orderId = String(formData.get("orderId") ?? "");
  const parsed = passwordInput.safeParse(String(formData.get("password") ?? ""));
  if (!parsed.success) return { error: parsed.error.issues[0].message };
  const rl = rateLimit(`register:${await clientIp()}`, LIMITS.register.max, LIMITS.register.windowMs);
  if (!rl.ok) return { error: rl.message };
  const guest = await getGuestUser();
  const order = guest ? await db.order.findUnique({ where: { id: orderId }, select: { userId: true } }) : null;
  if (!guest || order?.userId !== guest.id || isPlaceholderEmail(guest.email)) {
    return { error: "Use Forgot password with the email on your order to set a password." };
  }
  const user = await db.user.update({
    where: { id: guest.id },
    data: { role: "BUYER", passwordHash: await bcrypt.hash(parsed.data, 10), referralCode: await newReferralCode(guest.name) },
  });
  (await cookies()).delete(GUEST_COOKIE);
  await startSession(user);
  await rememberRequestLocale(user.id);
  await sendWelcomeEmail(user);
  redirect(`/orders/${encodeURIComponent(orderId)}?welcome=1`);
}
