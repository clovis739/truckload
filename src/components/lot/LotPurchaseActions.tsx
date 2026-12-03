"use client";

import { useState } from "react";
import { MessageCircle } from "lucide-react";
import { addToCart } from "@/app/actions/cart";
import { GaOnSubmit } from "@/components/analytics/GaEvent";
import type { GaItem } from "@/lib/analytics";
import { SubmitButton } from "@/components/SubmitButton";
import { Select } from "@/components/ui/Select";
import { useI18n } from "@/i18n/client";
import { whatsappOrderHref } from "@/lib/whatsapp-order";

export function LotPurchaseActions({ lot, gaItem, whatsapp, siteUrl }: {
  lot: { id: string; slug: string; title: string; available: number; unitCents: number };
  gaItem: GaItem;
  whatsapp?: string;
  siteUrl: string;
}) {
  const { t, locale } = useI18n();
  const [quantity, setQuantity] = useState(1);
  const href = whatsappOrderHref(whatsapp, [{ ...lot, quantity }], siteUrl, locale);
  return (
    <form action={addToCart} className="space-y-3 pt-2">
      <input type="hidden" name="lotId" value={lot.id} />
      <input type="hidden" name="quantity" value={quantity} />
      <GaOnSubmit name="add_to_cart" params={{ currency: "USD", items: [{ ...gaItem, quantity }] }} />
      {lot.available > 1 && (
        <label className="flex items-center justify-between text-sm">
          <span>{t("Quantity")}</span>
          <Select value={quantity} onChange={event => setQuantity(Number(event.target.value))} className="input w-24 shrink-0 py-2">
            {Array.from({ length: Math.min(lot.available, 20) }, (_, index) => index + 1).map(n => <option key={n} value={n}>{n}</option>)}
          </Select>
        </label>
      )}
      <SubmitButton name="intent" value="cart" className="btn-primary w-full py-3" pendingText={t("Adding…")}>{t("Add to cart")}</SubmitButton>
      <SubmitButton name="intent" value="buy" className="btn-dark w-full py-3" pendingText={t("Going to checkout…")}>{t("Buy now")}</SubmitButton>
      {href && <a href={href} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-full border border-[#128C7E] px-4 py-3 text-sm font-semibold text-[#0b6b60] hover:bg-[#128C7E]/5 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#128C7E]">
        <MessageCircle aria-hidden className="h-5 w-5" />{t("Order on WhatsApp")}
      </a>}
    </form>
  );
}
