import { lotCover } from "@/lib/lotImages";
import Link from "next/link";
import { redirect } from "next/navigation";
import { getShopper, isPlaceholderEmail } from "@/lib/guest";
import { getCart } from "@/lib/cart";
import { CheckoutForm } from "./CheckoutForm";
import { PrevIcon } from "@/components/Icons";
import { Lock } from "lucide-react";
import { privateMetadataT } from "@/lib/seo";
import { getSetting } from "@/lib/settings";
import { GaEvent } from "@/components/analytics/GaEvent";
import { gaMoney } from "@/lib/analytics";
import { getI18n } from "@/i18n/server";
import { db } from "@/lib/db";
import { findBlockingOrder } from "@/lib/order-placement";
import { ExistingOrderNotice } from "@/components/checkout/ExistingOrderNotice";
import { WhatsAppOrder } from "@/components/checkout/WhatsAppOrder";
import { whatsappOrderHref } from "@/lib/whatsapp-order";
import { requestSiteUrl } from "@/lib/site-url";

export const generateMetadata = () => privateMetadataT("Checkout");

export default async function CheckoutPage() {
  const [{ t, lh, locale }, business, siteUrl, shopper] = await Promise.all([getI18n(), getSetting("business"), requestSiteUrl(), getShopper()]);
  const contactHref = whatsappOrderHref(business.whatsapp, [], siteUrl, locale);
  // No account needed: guests check out with the cart this browser built (see src/lib/guest.ts).
  if (!shopper) redirect(lh("/cart"));
  const { user, isGuest } = shopper;
  const blockingOrder = await findBlockingOrder(db, user.id);
  if (blockingOrder) return <><ExistingOrderNotice order={blockingOrder} /><div className="container-pp max-w-2xl"><WhatsAppOrder href={contactHref} /></div></>;
  const [cart, checkout] = await Promise.all([getCart(user.id), getSetting("checkout")]);
  if (cart.items.length === 0 || cart.minimumsUnmet.length > 0 || cart.unavailable.length > 0) redirect(lh("/cart"));


  return (
    <div className="container-pp py-8">
      <GaEvent
        name="begin_checkout"
        params={{
          currency: "USD",
          value: gaMoney(cart.subtotalCents - cart.discountCents),
          ...(cart.promo?.ok && cart.promoCode ? { coupon: cart.promoCode } : {}),
          items: cart.items.map((i) => ({ item_id: i.lot.sku, item_name: i.lot.title, price: gaMoney(i.unitCents), quantity: i.quantity, item_category: i.lot.category.name })),
        }}
      />
      <div className="mb-6 flex flex-wrap items-end justify-between gap-3">
        <div>
          <Link href={lh("/cart")} className="text-xs text-muted hover:underline"><PrevIcon />{t("Back to cart")}</Link>
          <h1 className="font-display text-3xl font-bold">{t("Checkout")}</h1>
        </div>
        <p className="flex items-center gap-2 text-xs text-muted">
          <Lock aria-hidden className="h-4 w-4" />
          {t("Secure checkout")}
        </p>
      </div>
      <WhatsAppOrder href={whatsappOrderHref(business.whatsapp, cart.items.map(item => ({ title: item.lot.title, slug: item.lot.slug, quantity: item.quantity, unitCents: item.unitCents })), siteUrl, locale)} />
      <CheckoutForm
        items={cart.items.map((i) => ({
          id: i.id,
          slug: i.lot.slug,
          title: i.lot.title,
          hue: i.lot.category.hue,
          img: lotCover(i.lot, 160, 4 / 3).src,
          sellerId: i.lot.sellerId,
          sellerName: i.lot.seller.name,
          lotSize: i.lot.lotSize,
          condition: i.lot.condition,
          units: i.lot.units,
          quantity: i.quantity,
          unitCents: i.unitCents,
        }))}
        shipLines={cart.shipLines}
        subtotalCents={cart.subtotalCents}
        discountCents={cart.discountCents}
        promoCode={cart.promo?.ok ? cart.promoCode : ""}
        discountLabel={cart.discountLabel}
        pickupAvailable={false}
        net30Approved={user.certStatus === "APPROVED"}
        taxExempt={user.certStatus === "APPROVED"}
        email={isPlaceholderEmail(user.email) ? "" : user.email}
        guest={isGuest}
        config={{
          paymentTitle: checkout.paymentTitle,
          methods: checkout.paymentMethods.filter((m) => m.enabled).map(({ id, name, description, icon, logo }) => ({ id, name, description, icon, logo })),
          fields: checkout.fields,
          customFields: checkout.customFields,
        }}
        defaults={{
          shipName: user.businessName ?? (isGuest && user.name === "Guest" ? "" : user.name),
          shipAddress: user.shipAddress ?? "",
          shipCity: user.shipCity ?? "",
          shipRegion: user.shipRegion ?? "",
          shipPostal: user.shipPostal ?? "",
          shipCountry: user.shipCountry ?? "United States",
          phone: user.phone ?? "",
        }}
      />
    </div>
  );
}
