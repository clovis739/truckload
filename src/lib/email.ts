import "server-only";
import { sendEmail as sendRaw } from "./email-client";
import { esc, fillBrand, type EmailBrand } from "./email-layout";
import { rebrandText } from "./settings-schema";

export { emailConfigured, validEmail } from "./email-client";

/** The live brand for emails: name, logo accent and contact details from Admin → Business profile. */
export async function emailBrand(): Promise<EmailBrand> {
  try {
    const [{ getBrandLogo }, { getSettings }] = await Promise.all([import("./brand"), import("./settings")]);
    const [{ name, accent }, { business }] = await Promise.all([getBrandLogo(), getSettings()]);
    return { name, accent, phone: business.phone || undefined, whatsapp: business.whatsapp || undefined, email: business.salesEmail || business.email || undefined };
  } catch {
    return { name: process.env.STORE_NAME?.trim() || "Prime Source Liquidation" };
  }
}

/**
 * Sends an email in the current brand: the header lockup, footer name and contact details are filled in from the
 * business settings, and any "PalletPort" in the subject, text or HTML becomes the business name.
 */
export async function sendEmail(message: Parameters<typeof sendRaw>[0]) {
  const brand = await emailBrand();
  const name = brand.name;
  return sendRaw({
    ...message,
    subject: rebrandText(message.subject, name),
    text: rebrandText(message.text, name),
    ...(message.html ? { html: rebrandText(fillBrand(message.html, brand), esc(name)) } : {}),
  });
}
