/**
 * Branded, responsive HTML shell for every email the store sends (customers and the store team).
 * Pure module (no server-only / db imports) so `npm run email:preview` can render every template to files.
 *
 * Look: the site's brand — a navy→blue gradient line on top (like the navbar), the brand mark and two-line
 * "PRIME SOURCE / LIQUIDATION" lockup, blue pill buttons, light-blue eyebrow pills, and a navy footer with the
 * store's contact details and links.
 *
 * Brand details are filled in when the email is sent (fillBrand, called by sendEmail in src/lib/email.ts), so a
 * rename or new phone number in Admin → Business profile shows up in every email without touching templates.
 *
 * Email-client rules followed here: table layout, inline styles for everything that must survive Gmail/Outlook,
 * a <style> block only for progressive extras (mobile stacking, web fonts), PNG images with width/height and alt
 * text, a hidden preheader, and no background images, SVG or scripts.
 */

export const BRAND = {
  ink: "#0d253d",
  navy: "#00205f",
  signal: "#0b45c4",
  signalDark: "#0a3a9e",
  /** Light-blue tint (eyebrow pills, step numbers). */
  signalTint: "#dce8fd",
  sky: "#8fb3ff",
  sand: "#f6f9fc",
  line: "#e3e8ee",
  muted: "#64748d",
  text: "#3d4757",
  moss: "#2d6a4c",
  mossTint: "#e3f1ea",
  rust: "#b3371f",
  rustTint: "#fbe9e5",
} as const;

export const SANS = "Inter,'Helvetica Neue',Helvetica,Arial,sans-serif";
export const DISPLAY = "'Space Grotesk',Inter,'Helvetica Neue',Helvetica,Arial,sans-serif";

/** Placeholders the layout writes and fillBrand() replaces with the live business details. */
export const BRAND_TOKENS = { wordmark: "%%PP_WORDMARK%%", footerName: "%%PP_FOOTER_NAME%%", contact: "%%PP_CONTACT%%" } as const;
/** Kept for older callers: the wordmark placeholder. */
export const LOGO_WORDMARK = BRAND_TOKENS.wordmark;

export const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);

/** Site base URL for links and the logo (APP_URL, never a trailing slash). */
export function emailBase() {
  return (process.env.APP_URL || "https://primesourceliquidators.com").replace(/\/+$/, "");
}

/** Site base URL for links in an email, with /es for Spanish readers. */
export function emailLinkBase(lang: "en" | "es" = "en") {
  return lang === "es" ? `${emailBase()}/es` : emailBase();
}

// ---------- building blocks ----------

/** Label / value row. On phones the two cells stack (label above value). */
export function factRow(label: string, value: string, stack = true) {
  return `<tr${stack ? ' class="pp-stack"' : ""}><td class="pp-k" style="padding:10px 12px 10px 0;border-bottom:1px solid ${BRAND.line};color:${BRAND.muted};font-family:${SANS};font-size:13px;line-height:1.5;vertical-align:top;width:42%">${esc(label)}</td><td class="pp-v" style="padding:10px 0;border-bottom:1px solid ${BRAND.line};color:${BRAND.ink};font-family:${SANS};font-size:13px;line-height:1.5;font-weight:600;text-align:right;vertical-align:top;word-break:break-word">${esc(value)}</td></tr>`;
}

/** `stack: false` keeps label and value side by side on phones (short values such as money). */
export function factTable(rows: [string, string][], stack = true) {
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse">${rows.map(([k, v]) => factRow(k, v, stack)).join("")}</table>`;
}

export function sectionTitle(text: string) {
  return `<h2 style="margin:30px 0 8px;color:${BRAND.ink};font-family:${DISPLAY};font-size:16px;line-height:1.3;font-weight:700;letter-spacing:-0.2px">${esc(text)}</h2>`;
}

/** Highlighted reference box (order number, tracking number …). */
export function callout(label: string, value: string) {
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:separate;margin-top:22px"><tr><td style="padding:16px 18px;background:${BRAND.sand};border:1px solid ${BRAND.line};border-left:4px solid ${BRAND.signal};border-radius:12px"><div style="color:${BRAND.muted};font-family:${SANS};font-size:11px;font-weight:700;letter-spacing:.9px;text-transform:uppercase">${esc(label)}</div><div style="margin-top:4px;color:${BRAND.ink};font-family:${DISPLAY};font-size:20px;font-weight:700;letter-spacing:-0.3px;word-break:break-all">${esc(value)}</div></td></tr></table>`;
}

export function paragraph(html: string) {
  return `<p style="margin:14px 0 0;color:${BRAND.text};font-family:${SANS};font-size:14px;line-height:1.7">${html}</p>`;
}

/** Tinted note box: "info" (blue), "success" (green) or "warning" (red). `html` is already escaped. */
export function notice(html: string, tone: "info" | "success" | "warning" = "info") {
  const [bg, fg] = tone === "success" ? [BRAND.mossTint, BRAND.moss] : tone === "warning" ? [BRAND.rustTint, BRAND.rust] : [BRAND.signalTint, BRAND.signalDark];
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:separate;margin-top:18px"><tr><td style="padding:14px 16px;background:${bg};border-radius:12px;color:${fg};font-family:${SANS};font-size:13px;line-height:1.6;font-weight:600">${html}</td></tr></table>`;
}

/** Quoted block of free text (customer message, team note). */
export function quote(text: string) {
  return `<div style="padding:14px 16px;background:${BRAND.sand};border:1px solid ${BRAND.line};border-radius:12px;color:${BRAND.ink};font-family:${SANS};font-size:14px;line-height:1.7;white-space:pre-wrap;word-break:break-word">${esc(text)}</div>`;
}

/** Numbered steps ("What happens next"). Titles/texts are already escaped HTML. */
export function steps(items: { title: string; text: string }[]) {
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse">${items
    .map(
      (s, i) =>
        `<tr><td style="padding:12px 14px 12px 0;vertical-align:top;width:32px"><div style="width:28px;height:28px;border-radius:999px;background:${BRAND.signalTint};color:${BRAND.signalDark};font-family:${SANS};font-size:13px;font-weight:700;line-height:28px;text-align:center">${i + 1}</div></td><td style="padding:12px 0;${i < items.length - 1 ? `border-bottom:1px solid ${BRAND.line};` : ""}vertical-align:top"><div style="color:${BRAND.ink};font-family:${SANS};font-size:14px;font-weight:700;line-height:1.4">${s.title}</div><div style="margin-top:3px;color:${BRAND.text};font-family:${SANS};font-size:13px;line-height:1.6">${s.text}</div></td></tr>`,
    )
    .join("")}</table>`;
}

/**
 * Order progress tracker: Placed → Confirmed → Shipped → Delivered, with `current` steps done (0-based index of
 * the latest completed step). Labels are already translated.
 */
export function progress(labels: [string, string, string, string], current: number) {
  const cells = labels
    .map((label, i) => {
      const done = i <= current;
      return `<td width="25%" style="width:25%;padding:0 3px;vertical-align:top"><div style="height:6px;border-radius:999px;background:${done ? BRAND.signal : BRAND.line};font-size:0;line-height:0">&nbsp;</div><div style="margin-top:8px;color:${done ? BRAND.ink : BRAND.muted};font-family:${SANS};font-size:11px;font-weight:${done ? 700 : 500};line-height:1.3">${done ? "&#10003;&nbsp;" : ""}${esc(label)}</div></td>`;
    })
    .join("");
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;margin-top:22px;table-layout:fixed"><tr>${cells}</tr></table>`;
}

/** Product line items with quantity and line total. */
export function itemRows(items: { title: string; quantity: number; priceCents: number }[], qtyLabel: (n: number) => string, money: (c: number) => string) {
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse">${items
    .map(
      (i) =>
        `<tr><td style="padding:13px 12px 13px 0;border-bottom:1px solid ${BRAND.line};color:${BRAND.ink};font-family:${SANS};font-size:13px;line-height:1.5;font-weight:600">${esc(i.title)}<br><span style="color:${BRAND.muted};font-weight:400">${esc(qtyLabel(i.quantity))} &times; ${money(i.priceCents)}</span></td><td style="padding:13px 0;border-bottom:1px solid ${BRAND.line};color:${BRAND.ink};font-family:${SANS};font-size:13px;font-weight:700;text-align:right;white-space:nowrap;vertical-align:top">${money(i.priceCents * i.quantity)}</td></tr>`,
    )
    .join("")}</table>`;
}

/** Bold total row under the line items. */
export function grandTotal(label: string, value: string) {
  return `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;margin-top:6px"><tr><td style="padding:14px 0 0;border-top:2px solid ${BRAND.ink};color:${BRAND.ink};font-family:${DISPLAY};font-size:15px;font-weight:700">${esc(label)}</td><td style="padding:14px 0 0;border-top:2px solid ${BRAND.ink};color:${BRAND.ink};font-family:${DISPLAY};font-size:21px;font-weight:700;text-align:right;white-space:nowrap">${esc(value)}</td></tr></table>`;
}

/** Inline text link in the brand blue. */
export function link(label: string, href: string) {
  return `<a href="${esc(href)}" style="color:${BRAND.signalDark};font-weight:600;text-decoration:underline">${esc(label)}</a>`;
}

// ---------- the shell ----------

type Layout = {
  /** <title> and screen-reader heading context. */
  title: string;
  /** Inbox preview line (hidden in the body). */
  preheader: string;
  /** Small pill above the heading, e.g. "Order confirmation". */
  eyebrow?: string;
  /** Eyebrow colour: blue (default), green for good news, red for problems. */
  tone?: "info" | "success" | "warning";
  heading: string;
  /** Already-escaped HTML. */
  introHtml?: string;
  /** Already-escaped HTML for the main content. */
  bodyHtml?: string;
  cta?: { label: string; href: string };
  /** A quieter second link under the button. */
  secondary?: { label: string; href: string };
  /** Small print under the button, already escaped. */
  noteHtml?: string;
  /** Why they got this email (footer). */
  reason: string;
  /** Email language (customer's choice); text passed in is already translated. */
  lang?: "en" | "es";
  /** Store-team emails: a plainer footer without the customer links. */
  audience?: "customer" | "team";
};

export function emailLayout({ title, preheader, eyebrow, tone = "info", heading, introHtml = "", bodyHtml = "", cta, secondary, noteHtml, reason, lang = "en", audience = "customer" }: Layout) {
  const base = emailBase();
  const links = emailLinkBase(lang);
  const es = lang === "es";
  const [pillBg, pillFg] = tone === "success" ? [BRAND.mossTint, BRAND.moss] : tone === "warning" ? [BRAND.rustTint, BRAND.rust] : [BRAND.signalTint, BRAND.signalDark];
  const button = cta
    ? `<table role="presentation" cellpadding="0" cellspacing="0" style="border-collapse:separate;margin:0 auto" class="pp-full"><tr><td align="center" style="border-radius:999px;background:${BRAND.signal}"><a class="pp-btn" href="${esc(cta.href)}" style="display:inline-block;padding:15px 30px;border-radius:999px;background:${BRAND.signal};color:#ffffff;font-family:${SANS};font-size:15px;font-weight:700;line-height:1;text-decoration:none">${esc(cta.label)} &rarr;</a></td></tr></table>`
    : "";
  const second = secondary ? `<p style="margin:14px 0 0;text-align:center;font-family:${SANS};font-size:13px">${link(secondary.label, secondary.href)}</p>` : "";
  const footerLinks = audience === "customer"
    ? `<p style="margin:14px 0 0;font-family:${SANS};font-size:12px;line-height:1.6"><a href="${esc(links)}/lots" style="color:#ffffff;text-decoration:none;font-weight:600">${es ? "Ver lotes" : "Shop lots"}</a>&nbsp;&nbsp;&middot;&nbsp;&nbsp;<a href="${esc(links)}/help" style="color:#ffffff;text-decoration:none;font-weight:600">${es ? "Centro de ayuda" : "Help center"}</a>&nbsp;&nbsp;&middot;&nbsp;&nbsp;<a href="${esc(links)}/contact" style="color:#ffffff;text-decoration:none;font-weight:600">${es ? "Contacto" : "Contact us"}</a></p>`
    : `<p style="margin:14px 0 0;font-family:${SANS};font-size:12px;line-height:1.6"><a href="${esc(base)}/dashboard" style="color:#ffffff;text-decoration:none;font-weight:600">Open the admin</a></p>`;
  return `<!doctype html>
<html lang="${es ? "es" : "en"}" xmlns="http://www.w3.org/1999/xhtml">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="x-apple-disable-message-reformatting">
<meta name="format-detection" content="telephone=no,address=no,email=no,date=no">
<meta name="color-scheme" content="light only">
<meta name="supported-color-schemes" content="light only">
<title>${esc(title)}</title>
<link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=Space+Grotesk:wght@700&display=swap" rel="stylesheet">
<style>
  body { margin:0; padding:0; -webkit-text-size-adjust:100%; }
  a { color:${BRAND.signalDark}; }
  @media (max-width:620px) {
    .pp-outer { padding:0 !important; }
    .pp-card { border-radius:0 !important; }
    .pp-pad { padding-left:20px !important; padding-right:20px !important; }
    .pp-h1 { font-size:24px !important; }
    .pp-stack td { display:block !important; width:100% !important; text-align:left !important; }
    .pp-stack td.pp-k { padding:10px 0 0 !important; border-bottom:0 !important; }
    .pp-stack td.pp-v { padding:2px 0 10px !important; }
    .pp-full { width:100% !important; }
    .pp-btn { display:block !important; text-align:center !important; }
    .pp-hide { display:none !important; }
  }
</style>
</head>
<body style="margin:0;padding:0;background:${BRAND.sand}">
<div style="display:none;max-height:0;max-width:0;overflow:hidden;opacity:0;mso-hide:all">${esc(preheader)}&#8199;&#65279;&#847;&#8199;&#65279;&#847;&#8199;&#65279;&#847;&#8199;&#65279;&#847;&#8199;&#65279;&#847;&#8199;&#65279;&#847;</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse;background:${BRAND.sand}">
<tr><td align="center" class="pp-outer" style="padding:32px 12px">
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" class="pp-card" style="width:100%;max-width:600px;border-collapse:separate;background:#ffffff;border:1px solid ${BRAND.line};border-radius:18px;overflow:hidden">
    <tr><td style="height:4px;line-height:4px;font-size:0;background:${BRAND.signal};background-image:linear-gradient(90deg,${BRAND.navy},${BRAND.signal},${BRAND.sky})">&nbsp;</td></tr>
    <tr><td class="pp-pad" style="padding:22px 36px;border-bottom:1px solid ${BRAND.line}">
      <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="border-collapse:collapse"><tr>
        <td style="vertical-align:middle">
          <a href="${esc(audience === "team" ? `${base}/dashboard` : links)}" style="text-decoration:none">
            <table role="presentation" cellpadding="0" cellspacing="0" style="border-collapse:collapse"><tr>
              <td style="padding-right:11px;vertical-align:middle"><img src="${esc(base)}/logo.png" width="40" height="40" alt="" style="display:block;width:40px;height:40px;border:0;border-radius:10px;background:${BRAND.navy}"></td>
              <td style="vertical-align:middle">${BRAND_TOKENS.wordmark}</td>
            </tr></table>
          </a>
        </td>
        <td class="pp-hide" align="right" style="vertical-align:middle;color:${BRAND.muted};font-family:${SANS};font-size:11px;font-weight:600;letter-spacing:.6px;text-transform:uppercase">${audience === "team" ? "Store team" : es ? "Ofertas por camión" : "Truckload deals"}</td>
      </tr></table>
    </td></tr>
    <tr><td class="pp-pad" style="padding:32px 36px 4px">
      ${eyebrow ? `<span style="display:inline-block;padding:6px 12px;border-radius:999px;background:${pillBg};color:${pillFg};font-family:${SANS};font-size:11px;font-weight:700;letter-spacing:.9px;text-transform:uppercase">${esc(eyebrow)}</span>` : ""}
      <h1 class="pp-h1" style="margin:14px 0 0;color:${BRAND.ink};font-family:${DISPLAY};font-size:28px;line-height:1.18;font-weight:700;letter-spacing:-0.6px">${esc(heading)}</h1>
      ${introHtml ? `<p style="margin:12px 0 0;color:${BRAND.text};font-family:${SANS};font-size:15px;line-height:1.7">${introHtml}</p>` : ""}
    </td></tr>
    ${bodyHtml ? `<tr><td class="pp-pad" style="padding:0 36px 6px">${bodyHtml}</td></tr>` : ""}
    ${cta || noteHtml || secondary ? `<tr><td class="pp-pad" align="center" style="padding:30px 36px 36px">${button}${second}${noteHtml ? `<p style="margin:${cta || secondary ? "18px" : "0"} 0 0;color:${BRAND.muted};font-family:${SANS};font-size:12px;line-height:1.6;text-align:center">${noteHtml}</p>` : ""}</td></tr>` : `<tr><td style="padding:0 0 30px"></td></tr>`}
    <tr><td class="pp-pad" style="padding:26px 36px;background:${BRAND.navy};color:#c9d6f0;font-family:${SANS};font-size:12px;line-height:1.7">
      <div style="color:#ffffff;font-family:${DISPLAY};font-size:15px;font-weight:700;letter-spacing:-0.2px">${BRAND_TOKENS.footerName}</div>
      <div style="margin-top:2px">${es ? "Camiones completos y pallets de liquidación, con envío a todo EE. UU." : "Truckloads and pallets of liquidation stock, shipped across the US."}</div>
      ${BRAND_TOKENS.contact}
      ${footerLinks}
      <p style="margin:16px 0 0;padding-top:14px;border-top:1px solid rgba(255,255,255,0.14);color:#9fb0cf;font-size:11px;line-height:1.6">${esc(reason)}</p>
    </td></tr>
  </table>
</td></tr>
</table>
</body>
</html>`;
}

// ---------- brand fill (called when sending, and by the preview script) ----------

export type EmailBrand = {
  name: string;
  /** Part of the name shown in the brand blue (Admin → Business profile → logo accent). */
  accent?: string;
  phone?: string;
  whatsapp?: string;
  email?: string;
};

const DESCRIPTOR = /\s+(liquidation|liquidators|wholesale)$/i;

/** "Prime Source Liquidation" → PRIME SOURCE over a small tracked LIQUIDATION (the site's logo lockup). */
export function wordmarkHtml(name: string, accent = "") {
  const m = name.match(DESCRIPTOR);
  const main = m ? name.slice(0, m.index) : name;
  const sub = m ? m[1] : "";
  const i = accent ? main.lastIndexOf(accent) : -1;
  const mainHtml = i >= 0 ? `${esc(main.slice(0, i))}<span style="color:${BRAND.signal}">${esc(accent)}</span>${esc(main.slice(i + accent.length))}` : esc(main);
  return `<div style="color:${BRAND.ink};font-family:${DISPLAY};font-size:19px;font-weight:700;line-height:1;letter-spacing:-0.5px">${mainHtml}</div>${sub ? `<div style="margin-top:5px;color:${BRAND.muted};font-family:${SANS};font-size:9px;font-weight:700;line-height:1;letter-spacing:3px;text-transform:uppercase">${esc(sub)} &mdash;</div>` : ""}`;
}

function contactHtml(b: EmailBrand) {
  const items: string[] = [];
  const a = (href: string, label: string) => `<a href="${esc(href)}" style="color:#ffffff;text-decoration:none;font-weight:600;white-space:nowrap">${esc(label)}</a>`;
  if (b.phone) items.push(a(`tel:${b.phone.replace(/[^\d+]/g, "")}`, b.phone));
  if (b.whatsapp) items.push(a(`https://wa.me/${b.whatsapp.replace(/\D/g, "")}`, "WhatsApp"));
  if (b.email) items.push(a(`mailto:${b.email}`, b.email));
  return items.length ? `<p style="margin:12px 0 0;font-family:${SANS};font-size:12px;line-height:1.8">${items.join("&nbsp;&nbsp;&middot;&nbsp;&nbsp;")}</p>` : "";
}

/** Fills the brand placeholders in an email built with emailLayout(). */
export function fillBrand(html: string, b: EmailBrand) {
  const name = b.name.trim() || "Prime Source Liquidation";
  return html
    .split(BRAND_TOKENS.wordmark).join(wordmarkHtml(name, b.accent))
    .split(BRAND_TOKENS.footerName).join(esc(name))
    .split(BRAND_TOKENS.contact).join(contactHtml(b));
}

// ---------- password reset ----------

export function passwordResetEmailHtml(url: string, t: (s: string) => string = (s) => s, lang: "en" | "es" = "en") {
  return emailLayout({
    lang,
    title: t("Reset your PalletPort password"),
    preheader: t("Use this link within one hour to choose a new password."),
    eyebrow: t("Account security"),
    heading: t("Reset your password"),
    introHtml: esc(t("We received a request to reset the password for your PalletPort account. Tap the button below to choose a new one.")),
    bodyHtml: notice(esc(t("This link expires in one hour and can be used once."))),
    cta: { label: t("Choose a new password"), href: url },
    noteHtml: `${esc(t("If you didn't ask for this, you can ignore this email; your password won't change."))}<br><br>${esc(t("Button not working? Copy this link:"))}<br><a href="${esc(url)}" style="color:${BRAND.signalDark};word-break:break-all">${esc(url)}</a>`,
    reason: t("You are receiving this because a password reset was requested for your account."),
  });
}
