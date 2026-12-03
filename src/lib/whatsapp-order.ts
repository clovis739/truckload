export type WhatsAppOrderItem = { title: string; slug: string; quantity: number; unitCents: number };

/** A user-initiated conversation, with product details only; sending is completed in WhatsApp. */
export function whatsappOrderHref(number: string | undefined, items: WhatsAppOrderItem[], siteUrl: string, locale: "en" | "es" = "en"): string | null {
  const phone = (number ?? "").replace(/\D/g, "");
  if (!/^\d{7,15}$/.test(phone)) return null;
  const es = locale === "es";
  const money = (cents: number) => new Intl.NumberFormat(es ? "es-US" : "en-US", { style: "currency", currency: "USD" }).format(cents / 100);
  const lines = items.map(item => `${item.quantity} × ${item.title} — ${money(item.unitCents * item.quantity)}\n${siteUrl.replace(/\/$/, "")}/lots/${encodeURIComponent(item.slug)}`);
  const text = [
    es ? "Hola, me gustaría hacer un pedido por WhatsApp." : "Hi, I'd like to place an order on WhatsApp.",
    ...lines,
    items.length ? `${es ? "Subtotal de productos" : "Items subtotal"}: ${money(items.reduce((sum, item) => sum + item.unitCents * item.quantity, 0))}` : "",
    es ? "Por favor, confirmen la disponibilidad, el envío y el total final antes del pago." : "Please confirm availability, delivery, and the final total before payment.",
  ].filter(Boolean).join("\n\n");
  return `https://wa.me/${phone}?text=${encodeURIComponent(text)}`;
}
