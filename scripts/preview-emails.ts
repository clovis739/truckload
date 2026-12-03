/**
 * Renders every email (customer + store team, English + Spanish) to tmp/email-previews/*.html with sample data,
 * plus an index.html to click through them. Nothing is sent and no database is used.
 *
 *   npm run email:preview            → writes the files and lists any customer text missing a Spanish translation
 *
 * Brand details (name, phone, WhatsApp, email) come from STORE_NAME / PREVIEW_* env vars or sensible samples.
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { fillBrand, passwordResetEmailHtml } from "../src/lib/email-layout";
import {
  certificateEmail, certificateSubmittedTeamEmail, inquiryAutoReplyEmail, inquiryTeamEmail, newCustomerTeamEmail,
  newsletterWelcomeEmail, orderCancelledEmail, orderConfirmedEmail, orderDeliveredEmail, orderReceivedEmail,
  orderShippedEmail, passwordChangedEmail, paymentReceivedEmail, welcomeEmail, type Built, type OrderNotice, type Tr,
} from "../src/lib/email-templates";
import { ES } from "../src/i18n/es";
import { makeT } from "../src/i18n/config";
import { rebrandText } from "../src/lib/settings-schema";

process.env.AUTH_SECRET ||= "preview-secret-for-order-links";
process.env.APP_URL ||= "https://primesourceliquidators.com";

const brand = {
  name: process.env.STORE_NAME || "Prime Source Liquidation",
  phone: process.env.PREVIEW_PHONE || "(555) 010-2030",
  whatsapp: process.env.PREVIEW_WHATSAPP || "15550102030",
  email: process.env.PREVIEW_EMAIL || "sales@primesourceliquidators.com",
};

const order: OrderNotice = {
  id: "preview-order", number: "PP-MX7K2Q-4F", status: "PENDING", paymentMethod: "ZELLE", paymentName: "Zelle",
  subtotalCents: 584350, shippingCents: 10000, discountCents: 0, totalCents: 594350,
  deliveryMethod: "FREIGHT", dockAccess: false, residential: false,
  shipName: "Rivera Bin Store", shipAddress: "2400 Commerce Blvd", shipCity: "Austin", shipRegion: "TX", shipPostal: "78701", shipCountry: "United States",
  notes: "[Delivery phone: (512) 555-0144]\nPlease call 30 minutes before arrival.", poNumber: "PO-1182",
  trackingNo: "PRO 4471 2290 18", carrier: "Estes Express", amountPaidCents: 0,
  user: { name: "Maria Rivera", email: "maria@example.com", role: "BUYER" },
  items: [
    { title: "Target Toy Pallet Load — Customer Returns", quantity: 1, priceCents: 292175 },
    { title: "Smart Home Starter Mix — 4 Pallets", quantity: 1, priceCents: 292175 },
  ],
};
const pay = { name: "Zelle", instructions: "Send the total to payments@primesourceliquidators.com via Zelle.\nWe confirm as soon as it arrives.", logo: "" };
const paidOrder = { ...order, status: "CONFIRMED", paidAt: new Date(), amountPaidCents: order.totalCents, paymentInstructions: pay.instructions };
const inquiry = { id: "preview", topic: "CONTACT", name: "Maria Rivera", email: "maria@example.com", company: "Rivera Bin Store", body: "Hi! Do you have more Target toy loads coming next week? We'd take 2–3 truckloads." };
const customer = { id: "preview-user", name: "Maria Rivera", email: "maria@example.com", businessName: "Rivera Bin Store", businessType: "Bin store", referredBy: "ACME42", certNumber: "TX-1-23456-7890-1", certState: "TX" };

const missing = new Set<string>();
function tFor(lang: "en" | "es"): Tr {
  if (lang === "en") return makeT(null);
  const t = makeT(ES);
  return (text, vars) => { if (!(text in ES)) missing.add(text); return t(text, vars); };
}

const out = "tmp/email-previews";
mkdirSync(out, { recursive: true });
const files: { file: string; label: string; subject: string }[] = [];
const save = (file: string, label: string, mail: Built) => {
  writeFileSync(`${out}/${file}.html`, rebrandText(fillBrand(mail.html, brand), brand.name));
  files.push({ file, label, subject: rebrandText(mail.subject, brand.name) });
};

for (const lang of ["en", "es"] as const) {
  const t = tFor(lang);
  const L = lang.toUpperCase();
  save(`${lang}-01-order-received`, `${L} · Customer · Order received (auto-reply)`, orderReceivedEmail(order, "customer", pay, t, lang));
  save(`${lang}-02-order-received-guest`, `${L} · Customer · Order received (guest checkout)`, orderReceivedEmail({ ...order, user: { ...order.user, role: "GUEST" } }, "customer", pay, t, lang));
  save(`${lang}-03-order-confirmed`, `${L} · Customer · Order confirmed (awaiting payment)`, orderConfirmedEmail({ ...order, status: "CONFIRMED", paymentInstructions: pay.instructions }, t, lang));
  save(`${lang}-04-payment-received`, `${L} · Customer · Payment received`, paymentReceivedEmail(paidOrder, t, lang));
  save(`${lang}-05-shipped`, `${L} · Customer · Shipped`, orderShippedEmail({ ...paidOrder, status: "SHIPPED" }, false, t, lang));
  save(`${lang}-06-delivered`, `${L} · Customer · Delivered`, orderDeliveredEmail({ ...paidOrder, status: "DELIVERED" }, t, lang));
  save(`${lang}-07-cancelled`, `${L} · Customer · Cancelled`, orderCancelledEmail(order, { byBuyer: true }, t, lang));
  save(`${lang}-08-welcome`, `${L} · Customer · Welcome`, welcomeEmail(customer, t, lang));
  save(`${lang}-09-certificate-approved`, `${L} · Customer · Certificate approved`, certificateEmail(customer, "APPROVED", null, t, lang));
  save(`${lang}-10-certificate-rejected`, `${L} · Customer · Certificate needs attention`, certificateEmail(customer, "REJECTED", "The certificate number doesn't match the state. Please upload a clear copy.", t, lang));
  save(`${lang}-11-password-reset`, `${L} · Customer · Password reset`, { subject: t("Reset your PalletPort password"), text: "", html: passwordResetEmailHtml(`${process.env.APP_URL}/reset-password/preview`, t, lang) });
  save(`${lang}-12-password-changed`, `${L} · Customer · Password changed`, passwordChangedEmail(customer, t, lang));
  save(`${lang}-13-contact-auto-reply`, `${L} · Customer · Contact form auto-reply`, inquiryAutoReplyEmail(inquiry, t, lang));
  save(`${lang}-14-newsletter`, `${L} · Customer · Newsletter welcome`, newsletterWelcomeEmail(t, lang));
}
save("team-01-new-order", "Team · New order", orderReceivedEmail(order, "team", { ...pay, instructions: "" }));
save("team-02-buyer-cancelled", "Team · Buyer cancelled", orderCancelledEmail(paidOrder, { byBuyer: true, audience: "team" }));
save("team-03-inquiry", "Team · New inquiry", inquiryTeamEmail(inquiry));
save("team-04-newsletter", "Team · Newsletter sign-up", inquiryTeamEmail({ ...inquiry, topic: "NEWSLETTER", name: "", company: "", body: "" }));
save("team-05-new-customer", "Team · New customer account", newCustomerTeamEmail(customer));
save("team-06-certificate", "Team · Certificate to review", certificateSubmittedTeamEmail(customer));

writeFileSync(`${out}/index.html`, `<!doctype html><meta charset="utf-8"><title>Email previews</title><body style="font-family:system-ui;margin:0;display:grid;grid-template-columns:340px 1fr;height:100vh"><nav style="overflow:auto;border-right:1px solid #ddd;padding:12px">${files.map((f) => `<a href="${f.file}.html" target="v" style="display:block;padding:8px;border-radius:8px;color:#0d253d;text-decoration:none;font-size:13px"><b>${f.label}</b><br><span style="color:#64748d">${f.subject.replace(/</g, "&lt;")}</span></a>`).join("")}</nav><iframe name="v" src="${files[0].file}.html" style="border:0;width:100%;height:100%"></iframe></body>`);
console.log(`Wrote ${files.length} previews to ${out}/ (open index.html).`);
if (missing.size) console.log(`\nSpanish translations missing for ${missing.size} strings:\n${[...missing].map((s) => `  ${JSON.stringify(s)}`).join("\n")}`);
