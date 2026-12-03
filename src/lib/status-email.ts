import "server-only";
import { db } from "@/lib/db";
import { emailConfigured, sendEmail, validEmail } from "@/lib/email";
import { getUserLocale } from "@/lib/user-locale";
import { getI18n, getTFor } from "@/i18n/server";
import type { Locale } from "@/i18n/config";
import {
  certificateEmail, certificateSubmittedTeamEmail, inquiryAutoReplyEmail, inquiryTeamEmail, newCustomerTeamEmail,
  newsletterWelcomeEmail, orderCancelledEmail, orderConfirmedEmail, orderDeliveredEmail, orderShippedEmail,
  passwordChangedEmail, paymentReceivedEmail, welcomeEmail, type Built, type StatusOrder,
} from "@/lib/email-templates";
import { getSetting } from "@/lib/settings";

/**
 * Order-update and account emails. Every function here swallows its own errors: a mail problem must never undo or
 * block the admin action, checkout or signup that triggered it (the change is already saved when these run).
 */

async function deliver(to: string | undefined, mail: Built, idempotencyKey: string, replyTo?: string) {
  if (!emailConfigured() || !validEmail(to)) return;
  await sendEmail({ to: to!, subject: mail.subject, text: mail.text, html: mail.html, idempotencyKey, ...(replyTo ? { replyTo } : {}) });
}

/** The store team's inbox (EMAIL_TO). */
const teamInbox = () => process.env.EMAIL_TO?.trim();

/** The customer's language and its translator. */
async function customerLang(userId: string): Promise<{ lang: Locale; t: Awaited<ReturnType<typeof getTFor>> }> {
  const lang = await getUserLocale(userId);
  return { lang, t: await getTFor(lang) };
}

async function loadOrder(orderId: string): Promise<(StatusOrder & { userId: string }) | null> {
  return db.order.findUnique({
    where: { id: orderId },
    select: {
      id: true, userId: true, number: true, status: true, totalCents: true, subtotalCents: true, shippingCents: true, discountCents: true,
      deliveryMethod: true, paymentMethod: true, trackingNo: true, carrier: true, paidAt: true, amountPaidCents: true,
      shipName: true, shipAddress: true, shipCity: true, shipRegion: true, shipPostal: true,
      user: { select: { name: true, email: true, role: true } },
      items: { select: { title: true, quantity: true, priceCents: true } },
    },
  });
}

export type OrderEvent = "confirmed" | "paid" | "shipped" | "tracking" | "delivered" | "cancelled" | "buyer-cancelled";

export async function notifyOrderEvent(orderId: string, event: OrderEvent) {
  try {
    const o = await loadOrder(orderId);
    if (!o) return;
    const { lang, t } = await customerLang(o.userId);
    try {
      const method = (await getSetting("checkout")).paymentMethods.find((m) => m.id === o.paymentMethod);
      if (method) {
        o.paymentName = method.name;
        o.paymentLogo = method.logo;
        if (method.instructions) o.paymentInstructions = t(method.instructions);
      }
    } catch { /* Built-in names and marks remain available if settings cannot be read. */ }
    const jobs: Promise<unknown>[] = [];
    const to = o.user.email;
    if (event === "confirmed") jobs.push(deliver(to, orderConfirmedEmail(o, t, lang), `order-confirmed/${o.id}`));
    else if (event === "paid") jobs.push(deliver(to, paymentReceivedEmail(o, t, lang), `order-paid/${o.id}`));
    else if (event === "shipped" || event === "tracking") jobs.push(deliver(to, orderShippedEmail(o, event === "tracking", t, lang), `order-shipped/${o.id}/${o.trackingNo ?? ""}`));
    else if (event === "delivered") jobs.push(deliver(to, orderDeliveredEmail(o, t, lang), `order-delivered/${o.id}`));
    else {
      const byBuyer = event === "buyer-cancelled";
      jobs.push(deliver(to, orderCancelledEmail(o, { byBuyer }, t, lang), `order-cancelled/${o.id}`));
      if (byBuyer) jobs.push(deliver(teamInbox(), orderCancelledEmail(o, { byBuyer, audience: "team" }), `order-cancelled-team/${o.id}`, to));
    }
    await Promise.all(jobs.map((j) => j.catch(() => console.warn(`Order ${o.number}: the ${event} email could not be sent.`))));
  } catch {
    console.warn(`The ${event} email could not be prepared.`);
  }
}

/** Welcome email to a new account, and a "new customer" note to the store team. */
export async function sendWelcomeEmail(user: { id: string; name: string; email: string; businessName?: string | null; businessType?: string | null; referredBy?: string | null }) {
  try {
    const { lang, t } = await customerLang(user.id);
    await Promise.all([
      deliver(user.email, welcomeEmail(user, t, lang), `welcome/${user.id}`),
      deliver(teamInbox(), newCustomerTeamEmail(user), `new-customer/${user.id}`, user.email),
    ]);
  } catch {
    console.warn("The welcome email could not be sent.");
  }
}

export async function sendCertificateEmail(user: { id: string; name: string; email: string }, status: string, note?: string | null) {
  if (status !== "APPROVED" && status !== "REJECTED") return;
  try {
    const { lang, t } = await customerLang(user.id);
    await deliver(user.email, certificateEmail(user, status, note, t, lang), `certificate/${user.id}/${status}/${Date.now()}`);
  } catch {
    console.warn("The certificate email could not be sent.");
  }
}

/** A customer submitted a resale certificate: ask the store team to review it. */
export async function notifyCertificateSubmitted(user: { id: string; name: string; email: string; businessName?: string | null; certNumber: string; certState: string }) {
  try {
    await deliver(teamInbox(), certificateSubmittedTeamEmail(user), `certificate-submitted/${user.id}/${user.certNumber}`, user.email);
  } catch {
    console.warn("The certificate review notice could not be sent.");
  }
}

/** Security notice after a password change. */
export async function sendPasswordChangedEmail(user: { id: string; name: string; email: string }) {
  try {
    const { lang, t } = await customerLang(user.id);
    await deliver(user.email, passwordChangedEmail(user, t, lang), `password-changed/${user.id}/${Date.now()}`);
  } catch {
    console.warn("The password-changed email could not be sent.");
  }
}

/**
 * Contact form, newsletter box and program applications: the store team is notified, and the sender gets an
 * automatic reply in the language they used on the site (a welcome note for newsletter sign-ups).
 */
export async function notifyInquiry(d: { id: string; topic: string; name: string; email: string; company?: string; body: string }) {
  try {
    const { t, locale } = await getI18n();
    const newsletter = d.topic === "NEWSLETTER";
    await Promise.all([
      deliver(teamInbox(), inquiryTeamEmail(d), `inquiry/${d.id}`, d.email),
      deliver(d.email, newsletter ? newsletterWelcomeEmail(t, locale) : inquiryAutoReplyEmail(d, t, locale), `inquiry-reply/${d.id}`),
    ].map((j) => j.catch(() => console.warn("Inquiry saved, but an email about it could not be sent."))));
  } catch {
    console.warn("Inquiry saved, but its emails could not be prepared.");
  }
}
