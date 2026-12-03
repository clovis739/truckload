/**
 * Every email the store sends, as pure builders on top of email-layout.ts. Each returns { subject, html, text };
 * sending lives in order-email.ts (new orders), status-email.ts (order updates, account emails) and the actions.
 *
 * Customers                               Store team (EMAIL_TO)
 *   orderReceivedEmail  (auto-reply)        orderReceivedEmail(…, "team")
 *   orderConfirmedEmail                     orderCancelledEmail(…, { audience: "team" })  (buyer cancelled)
 *   paymentReceivedEmail                    inquiryTeamEmail       (contact form, newsletter, programs)
 *   orderShippedEmail                       newCustomerTeamEmail   (new account)
 *   orderDeliveredEmail                     certificateSubmittedTeamEmail
 *   orderCancelledEmail
 *   welcomeEmail, certificateEmail, passwordChangedEmail, inquiryAutoReplyEmail, newsletterWelcomeEmail
 *   (password reset: passwordResetEmailHtml in email-layout.ts)
 *
 * Customer text goes through `t` (the customer's language); team emails are English.
 */
import { money } from "./format";
import {
  BRAND, callout, emailBase, emailLayout, emailLinkBase, esc, factTable, grandTotal, itemRows, link, notice, paragraph,
  progress, quote, sectionTitle, steps,
} from "./email-layout";
import { paymentEmailHtml } from "./payment-email";
import { orderPath } from "./order-access";

/** Translation for the customer's language (identity for English and for team emails). */
export type Tr = (text: string, vars?: Record<string, string | number>) => string;
export type Lang = "en" | "es";
export const same: Tr = (text, vars) => (vars ? text.replace(/\{(\w+)\}/g, (m, k) => (k in vars ? String(vars[k]) : m)) : text);

export type Built = { subject: string; html: string; text: string };

type Item = { title: string; quantity: number; priceCents: number };

/** What the order-update emails need. */
export type StatusOrder = {
  id: string;
  number: string;
  status?: string;
  totalCents: number;
  subtotalCents?: number;
  shippingCents?: number;
  discountCents?: number;
  deliveryMethod: string;
  paymentMethod?: string;
  paymentName?: string;
  paymentLogo?: string;
  /** Payment instructions for manual methods (Admin → Site settings → Checkout), already translated. */
  paymentInstructions?: string;
  trackingNo?: string | null;
  carrier?: string | null;
  paidAt?: Date | null;
  amountPaidCents?: number;
  shipName: string;
  shipAddress: string;
  shipCity: string;
  shipRegion: string;
  shipPostal: string;
  user: { name: string; email: string; role?: string };
  items: Item[];
};

/** The full order, for the "order received" confirmation and the store notification. */
export type OrderNotice = StatusOrder & {
  status: string;
  paymentMethod: string;
  subtotalCents: number;
  shippingCents: number;
  discountCents: number;
  shipCountry: string;
  dockAccess: boolean;
  residential: boolean;
  phone?: string | null;
  poNumber?: string | null;
  notes?: string | null;
  promoCode?: string | null;
};

/** Payment method chosen at checkout (name, logo and instructions from Admin → Site settings → Checkout). */
export type PayNote = { name: string; instructions: string; logo?: string } | null;

const STATUS_LABEL: Record<string, string> = { PENDING: "Pending", CONFIRMED: "Confirmed", SHIPPED: "Shipped", DELIVERED: "Delivered", CANCELLED: "Cancelled" };
const PAYMENT_FALLBACK: Record<string, string> = { ZELLE: "Zelle", WIRE: "Wire / ACH", CARD: "Card", NET30: "Net 30 terms", CHIME: "Chime" };

// ---------- shared pieces ----------

const orderUrl = (o: { id: string }, lang: Lang = "en") => `${emailLinkBase(lang)}${orderPath(o.id)}`;
const adminOrderUrl = (o: { id: string }) => `${emailBase()}/dashboard/orders/${encodeURIComponent(o.id)}`;
const address = (o: StatusOrder & { shipCountry?: string }) => [o.shipAddress, o.shipCity, o.shipRegion, o.shipPostal, o.shipCountry].filter(Boolean).join(", ");
const itemsText = (o: StatusOrder, t: Tr = same) => o.items.map((i) => `- ${t("{qty} x {title} at {price} each", { qty: i.quantity, title: i.title, price: money(i.priceCents) })}`).join("\n");
const firstName = (name: string) => name.trim().split(/\s+/)[0] || name;
const customerReason = (t: Tr) => t("You are receiving this because you placed an order on our site.");
const progressLabels = (t: Tr): [string, string, string, string] => [t("Placed"), t("Confirmed"), t("Shipped"), t("Delivered")];
const payName = (o: StatusOrder, t: Tr) => t(o.paymentName || PAYMENT_FALLBACK[o.paymentMethod ?? ""] || o.paymentMethod || "");

/** Line items, totals and the payment method. */
function orderSummary(o: StatusOrder, t: Tr) {
  const totals: [string, string][] = [];
  if (o.subtotalCents !== undefined) totals.push([t("Subtotal"), money(o.subtotalCents)]);
  if (o.discountCents) totals.push([t("Discount"), `-${money(o.discountCents)}`]);
  if (o.shippingCents !== undefined) totals.push([t("Shipping"), o.deliveryMethod === "PICKUP" ? t("Pickup") : money(o.shippingCents)]);
  return (
    itemRows(o.items, (n) => t("Qty {n}", { n }), money) +
    (totals.length ? factTable(totals, false) : "") +
    grandTotal(t("Order total"), money(o.totalCents)) +
    paymentEmailHtml(o.paymentMethod, payName(o, t) || undefined, o.paymentLogo)
  );
}

function orderFacts(o: OrderNotice, t: Tr, team = false) {
  const savedNotes = o.notes ?? "";
  const phone = savedNotes.match(/^\[Delivery phone: ([^\]]+)\](?:\n|$)/)?.[1] ?? savedNotes.match(/^Phone: ([^\r\n]+)/)?.[1] ?? o.phone ?? "";
  const notes = savedNotes.replace(/^\[Delivery phone: [^\]]+\](?:\n|$)/, "").replace(/^Phone: [^\r\n]+(?:\n|$)/, "").trim();
  const rows: [string, string][] = [
    [t("Order status"), t(STATUS_LABEL[o.status] ?? o.status)],
    [t("Payment method"), payName(o, t)],
    [t("Receiving name"), o.shipName],
    [t("Ship to"), address(o)],
    ...(phone ? ([[t("Phone"), phone]] as [string, string][]) : []),
    ...(o.deliveryMethod !== "PICKUP" ? ([[t("Loading dock"), t(o.dockAccess ? "Available" : "Not available")], [t("Residential delivery"), t(o.residential ? "Yes" : "No")]] as [string, string][]) : []),
    ...(o.poNumber ? ([[t("PO number"), o.poNumber]] as [string, string][]) : []),
    ...(o.promoCode ? ([[t("Promo code"), o.promoCode]] as [string, string][]) : []),
    ...(notes ? ([[team ? "Customer notes" : t("Your notes"), notes]] as [string, string][]) : []),
  ];
  return rows;
}

// ---------- order received (customer auto-reply + store notification) ----------

export function orderReceivedEmail(o: OrderNotice, audience: "customer" | "team", pay: PayNote = null, t: Tr = same, lang: Lang = "en"): Built {
  const team = audience === "team";
  if (team) { t = same; lang = "en"; }
  const withPay: OrderNotice = { ...o, paymentName: pay?.name || o.paymentName, paymentLogo: pay?.logo || o.paymentLogo, paymentInstructions: pay?.instructions || undefined };
  const guest = o.user.role === "GUEST";

  if (team) {
    const heading = `New order ${o.number}`;
    const html = emailLayout({
      audience: "team",
      title: heading,
      preheader: `${o.user.name} · ${money(o.totalCents)} · ${o.items.length} lot${o.items.length === 1 ? "" : "s"} · ${payName(withPay, t)}`,
      eyebrow: "New order",
      heading,
      introHtml: `<strong>${esc(o.user.name)}</strong> placed an order for <strong>${money(o.totalCents)}</strong>. Reply to this email to contact the customer.`,
      bodyHtml:
        notice("Next: confirm the order (stock and freight), then mark it paid when the payment arrives. The customer is emailed at each step.") +
        callout("Order number", o.number) +
        sectionTitle("Items ordered") + orderSummary(withPay, t) +
        sectionTitle("Order details") + factTable(orderFacts(withPay, t, true)) +
        sectionTitle("Customer") + factTable([["Name", o.user.name], ["Email", o.user.email], ["Account", guest ? "Guest checkout (no account)" : "Registered account"]]),
      cta: { label: "Open the order", href: adminOrderUrl(o) },
      reason: "Store notification: an order was placed on the site.",
    });
    const text = [
      `New order ${o.number} from ${o.user.name} (${o.user.email})${guest ? " · guest checkout" : ""}`,
      `Total: ${money(o.totalCents)} · Payment: ${payName(withPay, t)}`,
      "", "Items:", itemsText(o),
      "", `Ship to: ${o.shipName}, ${address(o)}`,
      "", `Open the order: ${adminOrderUrl(o)}`,
    ].join("\n");
    return { subject: `New order ${o.number} · ${money(o.totalCents)} | PalletPort`, html, text };
  }

  const heading = t("Thanks, we've got your order");
  const payStep = t("Pay with {method}, the method you chose at checkout.", { method: payName(withPay, t) });
  const html = emailLayout({
    lang,
    title: heading,
    preheader: t("Order {number} · {total}. Our team will confirm it within one business day.", { number: o.number, total: money(o.totalCents) }),
    eyebrow: t("Order received"),
    heading,
    introHtml: t("Hi {name}, your order is in. Our team will confirm it and your freight within one business day. Here's a copy for your records.", { name: esc(firstName(o.user.name)) }),
    bodyHtml:
      callout(t("Order number"), o.number) +
      progress(progressLabels(t), 0) +
      sectionTitle(t("What happens next")) +
      steps([
        { title: esc(t("We confirm your order")), text: esc(t("Within one business day we check stock and freight and email you a confirmation.")) },
        { title: esc(t("You pay")), text: esc(payStep) },
      ]) +
      sectionTitle(t("Items ordered")) + orderSummary(withPay, t) +
      sectionTitle(t("Your details")) + factTable(orderFacts(withPay, t)) +
      (guest ? notice(esc(t("You checked out as a guest. Use the button below to track this order any time, no account needed."))) : ""),
    cta: { label: t("Track your order"), href: orderUrl(o, lang) },
    noteHtml: esc(t("Questions? Just reply to this email and our team will help.")),
    reason: t("You are receiving this because an order was placed with this email address on our site."),
  });
  const text = [
    t("Thanks, {name}. We have received your order.", { name: o.user.name }),
    `${t("Order")}: ${o.number}`, `${t("Order total")}: ${money(o.totalCents)}`, `${t("Payment method")}: ${payName(withPay, t)}`,
    "", `${t("Items")}:`, itemsText(o, t),
    "", `${t("Ship to")}: ${o.shipName}, ${address(o)}`,
    "", t("Our team will confirm your order within one business day."),
    `${t("Track your order")}: ${orderUrl(o, lang)}`,
  ].join("\n");
  return { subject: `${t("Order received")} · ${o.number} | PalletPort`, html, text };
}

// ---------- confirmed ----------

export function orderConfirmedEmail(o: StatusOrder, t: Tr = same, lang: Lang = "en"): Built {
  const heading = t("Your order is confirmed");
  const paid = Boolean(o.paidAt) || (o.amountPaidCents ?? 0) >= o.totalCents;
  const html = emailLayout({
    lang,
    title: heading,
    preheader: t("Order {number} is confirmed and your lots are reserved.", { number: o.number }),
    eyebrow: t("Confirmed"),
    tone: "success",
    heading,
    introHtml: t("Good news, {name}. We've confirmed order {number} and reserved your lots.", { name: esc(firstName(o.user.name)), number: `<strong>${esc(o.number)}</strong>` }),
    bodyHtml:
      callout(t("Order number"), o.number) +
      progress(progressLabels(t), 1) +
      (paid ? notice(esc(t("Payment received. Thank you!")), "success") : "") +
      sectionTitle(t("What happens next")) +
      paragraph(esc(t(paid ? "We're booking your freight now. You'll get tracking details by email as soon as it ships." : "As soon as your payment arrives we book your freight, and you'll get tracking details by email when it ships."))) +
      sectionTitle(t("Your order")) + orderSummary(o, t),
    cta: { label: t("View your order"), href: orderUrl(o, lang) },
    noteHtml: esc(t("Questions? Just reply to this email and our team will help.")),
    reason: customerReason(t),
  });
  const text = [heading, "", `${t("Order")}: ${o.number}`, `${t("Order total")}: ${money(o.totalCents)}`, "", itemsText(o, t),
    "", `${t("View your order")}: ${orderUrl(o, lang)}`].join("\n");
  return { subject: `${t("Order confirmed")} · ${o.number} | PalletPort`, html, text };
}

// ---------- payment received ----------

export function paymentReceivedEmail(o: StatusOrder, t: Tr = same, lang: Lang = "en"): Built {
  const heading = t("We received your payment");
  const amount = money(o.amountPaidCents || o.totalCents);
  const html = emailLayout({
    lang,
    title: heading,
    preheader: t("Payment of {amount} received for order {number}.", { amount, number: o.number }),
    eyebrow: t("Payment received"),
    tone: "success",
    heading,
    introHtml: t("Thanks, {name}. Your payment for order {number} is in.", { name: esc(firstName(o.user.name)), number: `<strong>${esc(o.number)}</strong>` }),
    bodyHtml:
      factTable([[t("Amount paid"), amount], [t("Payment method"), payName(o, t)], [t("Order"), o.number]], false) +
      progress(progressLabels(t), 1) +
      sectionTitle(t("What happens next")) +
      paragraph(esc(t("We're booking your freight now. You'll get tracking details by email as soon as it ships."))) +
      sectionTitle(t("Your order")) + orderSummary(o, t),
    cta: { label: t("View your order"), href: orderUrl(o, lang) },
    noteHtml: esc(t("Questions? Just reply to this email and our team will help.")),
    reason: customerReason(t),
  });
  const text = [heading, "", `${t("Order")}: ${o.number}`, `${t("Amount paid")}: ${amount}`, "", t("We're booking your freight now. You'll get tracking details by email as soon as it ships."), "", `${t("View your order")}: ${orderUrl(o, lang)}`].join("\n");
  return { subject: `${t("Payment received")} · ${o.number} | PalletPort`, html, text };
}

// ---------- shipped ----------

export function orderShippedEmail(o: StatusOrder, updated = false, t: Tr = same, lang: Lang = "en"): Built {
  const pickup = o.deliveryMethod === "PICKUP";
  const heading = t(pickup ? "Your order has been picked up" : updated ? "Your tracking details were updated" : "Your order is on its way");
  const details: [string, string][] = pickup
    ? [[t("Order"), o.number], [t("Picked up by"), o.shipName || o.user.name]]
    : [[t("Order"), o.number], ...(o.carrier ? ([[t("Carrier"), o.carrier]] as [string, string][]) : []), [t("Delivering to"), address(o)]];
  const intro = pickup
    ? t("Thanks, {name}. We hope your lots sell fast.", { name: esc(firstName(o.user.name)) })
    : `${t("Good news, {name}. Your freight is on its way.", { name: esc(firstName(o.user.name)) })} ${t(o.trackingNo ? "Use the PRO / tracking number below with the carrier to follow the delivery." : "We'll share tracking details as soon as the carrier provides them.")}`;
  const html = emailLayout({
    lang,
    title: heading,
    preheader: `${t("Order {number} shipped", { number: o.number })}${o.carrier ? ` · ${o.carrier}` : ""}${o.trackingNo ? ` · PRO ${o.trackingNo}` : ""}.`,
    eyebrow: t(pickup ? "Picked up" : updated ? "Tracking update" : "Shipped"),
    heading,
    introHtml: intro,
    bodyHtml:
      (o.trackingNo && !pickup ? callout(t("PRO / tracking number"), o.trackingNo) : callout(t("Order number"), o.number)) +
      (pickup ? "" : progress(progressLabels(t), 2)) +
      sectionTitle(t(pickup ? "Order details" : "Shipment details")) +
      factTable(details) +
      (pickup ? "" : sectionTitle(t("When the truck arrives")) + steps([
        { title: esc(t("Count and inspect")), text: esc(t("Count the pallets and check the shrink-wrap before you sign.")) },
        { title: esc(t("Note any damage")), text: esc(t("Write any damage or missing pallets on the delivery receipt (bill of lading) and take photos.")) },
        { title: esc(t("Tell us the same day")), text: esc(t("Reply to this email with the photos so we can help with a claim.")) },
      ])) +
      sectionTitle(t("What's in it")) + orderSummary(o, t),
    cta: { label: t("Track your order"), href: orderUrl(o, lang) },
    noteHtml: esc(t("Questions about your delivery? Reply to this email and our team will help.")),
    reason: customerReason(t),
  });
  const text = [
    heading, "",
    `${t("Order")}: ${o.number}`,
    ...(pickup ? [] : [o.carrier ? `${t("Carrier")}: ${o.carrier}` : "", o.trackingNo ? `${t("PRO / tracking number")}: ${o.trackingNo}` : "", `${t("Delivering to")}: ${address(o)}`]).filter(Boolean),
    "", itemsText(o, t), "",
    ...(pickup ? [] : [t("When the truck arrives: count the pallets and note any damage on the delivery receipt before you sign, then reply to this email the same day."), ""]),
    `${t("Track your order")}: ${orderUrl(o, lang)}`,
  ].join("\n");
  return { subject: `${heading} · ${o.number} | PalletPort`, html, text };
}

// ---------- delivered ----------

export function orderDeliveredEmail(o: StatusOrder, t: Tr = same, lang: Lang = "en"): Built {
  const heading = t("Your order was delivered");
  const html = emailLayout({
    lang,
    title: heading,
    preheader: t("Order {number} was marked delivered.", { number: o.number }),
    eyebrow: t("Delivered"),
    tone: "success",
    heading,
    introHtml: t("Hi {name}, the carrier has marked order {number} as delivered. We hope everything arrived in good shape.", { name: esc(firstName(o.user.name)), number: `<strong>${esc(o.number)}</strong>` }),
    bodyHtml:
      progress(progressLabels(t), 3) +
      sectionTitle(t("What was delivered")) + orderSummary(o, t) +
      sectionTitle(t("Something not right?")) +
      paragraph(esc(t("If pallets are missing or damaged, or the contents don't match the manifest, reply to this email with photos as soon as you can so we can look into it."))) +
      sectionTitle(t("How did it go?")) +
      paragraph(`${esc(t("A quick review helps other resellers buy with confidence."))} ${link(t("Leave a review"), orderUrl(o, lang))}`),
    cta: { label: t("See the newest lots"), href: `${emailLinkBase(lang)}/new` },
    secondary: { label: t("View your order"), href: orderUrl(o, lang) },
    reason: customerReason(t),
  });
  const text = [heading, "", `${t("Order")}: ${o.number}`, "", itemsText(o, t), "", t("If anything is missing or damaged, reply to this email with photos."), "", `${t("View your order")}: ${orderUrl(o, lang)}`].join("\n");
  return { subject: `${t("Delivered")} · ${o.number} | PalletPort`, html, text };
}

// ---------- cancelled ----------

export function orderCancelledEmail(o: StatusOrder, opts: { byBuyer?: boolean; audience?: "customer" | "team" } = {}, t: Tr = same, lang: Lang = "en"): Built {
  const team = opts.audience === "team";
  if (team) { t = same; lang = "en"; }
  const paid = Boolean(o.paidAt) || (o.amountPaidCents ?? 0) > 0;
  const heading = team ? `Order ${o.number} was cancelled by the buyer` : t("Your order was cancelled");
  const intro = team
    ? `<strong>${esc(o.user.name)}</strong> (${esc(o.user.email)}) cancelled this order. The lots are back in stock.`
    : opts.byBuyer
      ? t("Hi {name}, as requested, order {number} has been cancelled.", { name: esc(firstName(o.user.name)), number: `<strong>${esc(o.number)}</strong>` })
      : t("Hi {name}, order {number} has been cancelled by our team. If you weren't expecting this, reply to this email and we'll explain.", { name: esc(firstName(o.user.name)), number: `<strong>${esc(o.number)}</strong>` });
  const refund = money(o.amountPaidCents || o.totalCents);
  const payment = team
    ? notice(esc(paid ? `This order was paid (${refund}). Arrange the refund.` : "No payment was recorded for this order."), paid ? "warning" : "info")
    : paid
      ? notice(`<strong>${esc(t("About your payment:"))}</strong> ${esc(t("our team will arrange a refund of the {amount} you paid. Reply to this email if you have any questions about the refund.", { amount: refund }))}`)
      : notice(esc(t("No payment was taken for this order, so there is nothing to refund.")));
  const html = emailLayout({
    lang,
    audience: team ? "team" : "customer",
    title: heading,
    preheader: team ? `${o.user.name} cancelled ${o.number} (${money(o.totalCents)}).` : t("Order {number} has been cancelled.", { number: o.number }),
    eyebrow: team ? "Order cancelled" : t("Cancelled"),
    tone: "warning",
    heading,
    introHtml: intro,
    bodyHtml: callout(team ? "Order number" : t("Order number"), o.number) + payment + sectionTitle(team ? "Cancelled items" : t("Cancelled items")) + orderSummary(o, t),
    cta: team ? { label: "Open the order", href: adminOrderUrl(o) } : { label: t("Browse lots in stock"), href: `${emailLinkBase(lang)}/lots` },
    noteHtml: team ? undefined : esc(t("Questions? Just reply to this email.")),
    reason: team ? "Store notification: a buyer cancelled an order on the site." : customerReason(t),
  });
  const text = [heading, "", `${t("Order")}: ${o.number}`, "", itemsText(o, t), "", team ? (paid ? `Paid ${refund}: arrange the refund.` : "No payment recorded.") : paid ? t("Our team will arrange a refund of the {amount} you paid.", { amount: refund }) : t("No payment was taken for this order."), "", team ? adminOrderUrl(o) : `${t("Browse lots")}: ${emailLinkBase(lang)}/lots`].join("\n");
  return { subject: `${team ? "Buyer cancelled" : t("Cancelled")} · ${o.number} | PalletPort`, html, text };
}

// ---------- welcome ----------

export function welcomeEmail(u: { name: string; businessName?: string | null }, t: Tr = same, lang: Lang = "en"): Built {
  const base = emailLinkBase(lang);
  const heading = t("Welcome to PalletPort, {name}", { name: firstName(u.name) });
  const ready = u.businessName ? t("Your account for {business} is ready.", { business: `<strong>${esc(u.businessName)}</strong>` }) : esc(t("Your account is ready."));
  const html = emailLayout({
    lang,
    title: heading,
    preheader: t("Your account is ready. Here's how buying works."),
    eyebrow: t("Account created"),
    tone: "success",
    heading,
    introHtml: `${ready} ${esc(t("Every lot on PalletPort comes with a manifest and a condition grade, at one fixed price."))}`,
    bodyHtml:
      sectionTitle(t("How buying works")) +
      steps([
        { title: esc(t("Pick your lots")), text: `${esc(t("Browse by category, lot size or condition and open the manifest to see what's inside."))} ${link(t("Browse lots"), `${base}/lots`)}` },
        { title: esc(t("Check out")), text: esc(t("Pay the listed price. Shipping is a flat $100 per order, delivered across the US.")) },
        { title: esc(t("Track every order")), text: `${esc(t("Your orders, saved lots and receipts live in your account."))} ${link(t("Open your account"), `${base}/account`)}` },
      ]) +
      notice(`${esc(t("Reselling? Add your resale certificate for tax-exempt checkout where it applies."))} ${link(t("Add certificate"), `${base}/account/verification`)}`),
    cta: { label: t("Start browsing"), href: `${base}/lots` },
    noteHtml: esc(t("Questions before your first order? Just reply to this email.")),
    reason: t("You are receiving this because you created an account on our site."),
  });
  const text = [heading, "", t("Your account is ready."), "", `1. ${t("Pick your lots")}: ${base}/lots`, `2. ${t("Pay the listed price. Shipping is a flat $100 per order, delivered across the US.")}`, `3. ${t("Add your resale certificate for tax-exempt checkout:")} ${base}/account/verification`, "", t("Questions? Just reply to this email.")].join("\n");
  return { subject: t("Welcome to PalletPort"), html, text };
}

// ---------- resale certificate ----------

export function certificateEmail(u: { name: string }, status: "APPROVED" | "REJECTED", note?: string | null, t: Tr = same, lang: Lang = "en"): Built {
  const base = emailLinkBase(lang);
  const approved = status === "APPROVED";
  const heading = t(approved ? "You're a verified reseller" : "We couldn't verify your certificate");
  const html = emailLayout({
    lang,
    title: heading,
    preheader: t(approved ? "Your resale certificate is approved for tax-exempt checkout where it applies." : "Please update your resale certificate so we can verify your account."),
    eyebrow: t(approved ? "Certificate approved" : "Certificate needs attention"),
    tone: approved ? "success" : "warning",
    heading,
    introHtml: approved
      ? t("Hi {name}, we've approved your resale certificate for tax-exempt checkout where it applies.", { name: esc(firstName(u.name)) })
      : t("Hi {name}, we reviewed your resale certificate but couldn't approve it yet. You can upload an updated one from your account.", { name: esc(firstName(u.name)) }),
    bodyHtml: (approved ? factTable([[t("Status"), t("Verified reseller")], [t("Sales tax"), t("Tax-exempt checkout")]]) : "") + (note ? sectionTitle(t(approved ? "Note from our team" : "What we need")) + quote(note) : ""),
    cta: approved ? { label: t("Shop lots"), href: `${base}/lots` } : { label: t("Update certificate"), href: `${base}/account/verification` },
    noteHtml: esc(t("Questions? Just reply to this email.")),
    reason: t("You are receiving this because you submitted a resale certificate on our site."),
  });
  const text = [heading, "", t(approved ? "Your resale certificate is approved for tax-exempt checkout where it applies." : "Please upload an updated resale certificate."), note ? `\n${t("Note")}: ${note}` : "", "", approved ? `${t("Shop lots")}: ${base}/lots` : `${t("Update certificate")}: ${base}/account/verification`].join("\n");
  return { subject: approved ? t("Your resale certificate is approved | PalletPort") : t("Action needed: resale certificate | PalletPort"), html, text };
}

// ---------- password changed ----------

export function passwordChangedEmail(u: { name: string }, t: Tr = same, lang: Lang = "en"): Built {
  const base = emailLinkBase(lang);
  const heading = t("Your password was changed");
  const html = emailLayout({
    lang,
    title: heading,
    preheader: t("The password for your account was just changed."),
    eyebrow: t("Account security"),
    heading,
    introHtml: t("Hi {name}, the password for your account was just changed. For your security, you've been signed out everywhere.", { name: esc(firstName(u.name)) }),
    bodyHtml: notice(esc(t("Wasn't you? Reset your password right away and reply to this email so we can help secure your account.")), "warning"),
    cta: { label: t("Sign in"), href: `${base}/login` },
    secondary: { label: t("Reset your password"), href: `${base}/forgot-password` },
    reason: t("You are receiving this because the password for your account was changed."),
  });
  const text = [heading, "", t("Wasn't you? Reset your password right away and reply to this email so we can help secure your account."), "", `${t("Reset your password")}: ${base}/forgot-password`].join("\n");
  return { subject: t("Your password was changed | PalletPort"), html, text };
}

// ---------- contact form, newsletter and program applications ----------

export const INQUIRY_TOPIC: Record<string, string> = {
  CONTACT: "Contact", NEWSLETTER: "Newsletter sign-up", PRO: "Pro program", VOLUME: "Volume buyer",
  AFFILIATE: "Affiliate program", EVENTS: "Lot drops", INTEGRATIONS: "Integrations",
};

type Inquiry = { id?: string; topic: string; name: string; email: string; company?: string; body: string };

/** To the store team. */
export function inquiryTeamEmail(d: Inquiry): Built {
  const topic = INQUIRY_TOPIC[d.topic] ?? d.topic;
  const who = d.name || d.email;
  const newsletter = d.topic === "NEWSLETTER";
  const heading = newsletter ? `New newsletter subscriber` : `${topic} message from ${who}`;
  const html = emailLayout({
    audience: "team",
    title: heading,
    preheader: newsletter ? `${d.email} subscribed to the newsletter.` : `${who}: ${d.body.slice(0, 90)}`,
    eyebrow: newsletter ? "Newsletter" : "New inquiry",
    heading,
    introHtml: newsletter ? "Someone joined the newsletter from the site." : "Reply directly to this email to answer the customer. They have been sent an automatic confirmation.",
    bodyHtml:
      factTable([["Topic", topic], ...(d.name ? ([["Name", d.name]] as [string, string][]) : []), ["Email", d.email], ...(d.company ? ([["Company", d.company]] as [string, string][]) : [])]) +
      (d.body ? sectionTitle("Message") + quote(d.body) : ""),
    cta: { label: "Open the inbox", href: `${emailBase()}/dashboard/inbox` },
    reason: "Store notification: someone used a form on the site.",
  });
  const text = [`Topic: ${topic}`, `Name: ${d.name}`, `Email: ${d.email}`, d.company ? `Company: ${d.company}` : "", "", d.body].filter((l, i) => i > 3 || l).join("\n");
  return { subject: newsletter ? `New newsletter subscriber: ${d.email} | PalletPort` : `New ${topic.toLowerCase()} message from ${who} | PalletPort`, html, text };
}

/** Automatic reply to the person who sent a message (not for newsletter sign-ups). */
export function inquiryAutoReplyEmail(d: Inquiry, t: Tr = same, lang: Lang = "en"): Built {
  const base = emailLinkBase(lang);
  const heading = t("Thanks, we got your message");
  const html = emailLayout({
    lang,
    title: heading,
    preheader: t("Our team will reply within one business day."),
    eyebrow: t("Message received"),
    heading,
    introHtml: d.name
      ? t("Hi {name}, thanks for reaching out. Our team will reply within one business day.", { name: esc(firstName(d.name)) })
      : esc(t("Thanks for reaching out. Our team will reply within one business day.")),
    bodyHtml:
      (d.body ? sectionTitle(t("Your message")) + quote(d.body) : "") +
      sectionTitle(t("While you wait")) +
      steps([
        { title: esc(t("Browse what's in stock")), text: `${esc(t("New truckloads and pallets go up every week, each with a manifest."))} ${link(t("See the newest lots"), `${base}/new`)}` },
        { title: esc(t("Find a quick answer")), text: `${esc(t("Shipping, payment and returns are covered in our help center."))} ${link(t("Help center"), `${base}/help`)}` },
      ]),
    cta: { label: t("Browse lots"), href: `${base}/lots` },
    noteHtml: esc(t("Need to add something? Just reply to this email.")),
    reason: t("You are receiving this because you sent us a message through our site."),
  });
  const text = [heading, "", t("Our team will reply within one business day."), "", d.body ? `${t("Your message")}:\n${d.body}\n` : "", `${t("Browse lots")}: ${base}/lots`].join("\n");
  return { subject: t("We got your message | PalletPort"), html, text };
}

/** Confirmation for a newsletter sign-up. */
export function newsletterWelcomeEmail(t: Tr = same, lang: Lang = "en"): Built {
  const base = emailLinkBase(lang);
  const heading = t("You're on the list");
  const html = emailLayout({
    lang,
    title: heading,
    preheader: t("The Monday Manifest: new loads, price drops and buying tips every Monday."),
    eyebrow: t("The Monday Manifest"),
    tone: "success",
    heading,
    introHtml: esc(t("Thanks for subscribing. Every Monday we'll send you what's new, so you see the best loads first.")),
    bodyHtml:
      sectionTitle(t("What you'll get")) +
      steps([
        { title: esc(t("New truckloads and pallets")), text: esc(t("Fresh lots with manifests, before they sell out.")) },
        { title: esc(t("Price drops")), text: esc(t("Lots that just got cheaper.")) },
        { title: esc(t("Buying tips")), text: esc(t("Short guides on grading, freight and reselling.")) },
      ]),
    cta: { label: t("See the newest lots"), href: `${base}/new` },
    noteHtml: esc(t("Changed your mind? Reply with \"unsubscribe\" and we'll take you off the list.")),
    reason: t("You are receiving this because you signed up for our newsletter on our site."),
  });
  const text = [heading, "", t("Thanks for subscribing. Every Monday we'll send you what's new, so you see the best loads first."), "", `${t("See the newest lots")}: ${base}/new`, "", t("Changed your mind? Reply with \"unsubscribe\" and we'll take you off the list.")].join("\n");
  return { subject: t("You're on the list | PalletPort"), html, text };
}

// ---------- store team: accounts ----------

export function newCustomerTeamEmail(u: { id: string; name: string; email: string; businessName?: string | null; businessType?: string | null; referredBy?: string | null }): Built {
  const heading = `New customer: ${u.businessName || u.name}`;
  const html = emailLayout({
    audience: "team",
    title: heading,
    preheader: `${u.name} (${u.email}) created an account.`,
    eyebrow: "New account",
    tone: "success",
    heading,
    introHtml: "A buyer created an account on the site. Reply to this email to welcome them personally.",
    bodyHtml: factTable([
      ["Name", u.name], ["Email", u.email],
      ...(u.businessName ? ([["Business", u.businessName]] as [string, string][]) : []),
      ...(u.businessType ? ([["Business type", u.businessType]] as [string, string][]) : []),
      ...(u.referredBy ? ([["Referred by code", u.referredBy]] as [string, string][]) : []),
    ]),
    cta: { label: "Open the customer", href: `${emailBase()}/dashboard/customers/${encodeURIComponent(u.id)}` },
    reason: "Store notification: a customer account was created on the site.",
  });
  return { subject: `New customer: ${u.businessName || u.name} | PalletPort`, html, text: [`New customer: ${u.name} (${u.email})`, u.businessName ? `Business: ${u.businessName}` : "", `${emailBase()}/dashboard/customers/${u.id}`].filter(Boolean).join("\n") };
}

export function certificateSubmittedTeamEmail(u: { id: string; name: string; email: string; businessName?: string | null; certNumber: string; certState: string }): Built {
  const heading = `Resale certificate to review: ${u.businessName || u.name}`;
  const html = emailLayout({
    audience: "team",
    title: heading,
    preheader: `${u.name} submitted certificate ${u.certNumber} (${u.certState}).`,
    eyebrow: "Needs review",
    heading,
    introHtml: "A customer submitted a resale certificate. Approve or reject it from their customer page; they are emailed either way.",
    bodyHtml: factTable([["Name", u.name], ["Email", u.email], ...(u.businessName ? ([["Business", u.businessName]] as [string, string][]) : []), ["Certificate number", u.certNumber], ["Issuing state", u.certState]]),
    cta: { label: "Review the certificate", href: `${emailBase()}/dashboard/customers/${encodeURIComponent(u.id)}` },
    reason: "Store notification: a resale certificate was submitted on the site.",
  });
  return { subject: `Certificate to review: ${u.businessName || u.name} | PalletPort`, html, text: [`${u.name} (${u.email}) submitted certificate ${u.certNumber} (${u.certState}).`, `${emailBase()}/dashboard/customers/${u.id}`].join("\n") };
}

/** Kept so BRAND stays importable from here for older callers. */
export { BRAND };
