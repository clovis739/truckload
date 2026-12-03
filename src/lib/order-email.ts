import "server-only";
import { emailConfigured, sendEmail, validEmail } from "@/lib/email";
import { db } from "@/lib/db";
import { getUserLocale } from "@/lib/user-locale";
import { getTFor } from "@/i18n/server";
import { getSetting } from "@/lib/settings";
import { orderReceivedEmail, same, type Lang, type OrderNotice, type PayNote, type Tr } from "@/lib/email-templates";

/**
 * After an order is placed: the customer's automatic confirmation ("Thanks, we've got your order") and the store
 * team's "New order" notification. Email failures never undo checkout.
 */
export async function notifyStoreOfOrder(order: OrderNotice, t: Tr = same, lang: Lang = "en") {
  const adminTo = process.env.EMAIL_TO?.trim();
  if (!emailConfigured()) {
    console.warn(`Order ${order.number} was saved, but email sending is not configured.`);
    return;
  }
  let pay: PayNote = null;
  try {
    const m = (await getSetting("checkout")).paymentMethods.find((x) => x.id === order.paymentMethod);
    if (m) pay = { name: m.name, instructions: m.instructions && order.status === "PENDING" ? t(m.instructions) : "", logo: m.logo };
  } catch {
    /* settings unavailable: send without payment instructions */
  }
  const customer = orderReceivedEmail(order, "customer", pay, t, lang);
  const jobs: Promise<unknown>[] = [
    sendEmail({ to: order.user.email, ...customer, idempotencyKey: `order-customer/${order.id}` })
      .catch(() => console.warn(`Order ${order.number} was saved, but its customer confirmation could not be sent.`)),
  ];
  if (validEmail(adminTo)) {
    const team = orderReceivedEmail(order, "team", pay && { ...pay, instructions: "" });
    jobs.push(
      sendEmail({ to: adminTo!, replyTo: order.user.email, ...team, idempotencyKey: `order-admin/${order.id}` })
        .catch(() => console.warn(`Order ${order.number} was saved, but its store notification could not be sent.`)),
    );
  } else {
    console.warn(`Order ${order.number} was saved, but EMAIL_TO is not a valid inbox address.`);
  }
  await Promise.all(jobs);
}

/** Load the saved checkout details only after commit. Never let a mail or follow-up read failure interrupt checkout. */
export async function notifyCreatedOrder(orderId: string) {
  try {
    const order = await db.order.findUnique({
      where: { id: orderId },
      include: { user: { select: { name: true, email: true, role: true } }, items: { select: { title: true, quantity: true, priceCents: true } } },
    });
    if (order) {
      const lang = await getUserLocale(order.userId);
      await notifyStoreOfOrder(order, await getTFor(lang), lang);
    }
  } catch {
    console.warn("The order was saved, but email confirmation could not be prepared.");
  }
}
