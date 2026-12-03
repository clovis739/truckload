"use client";
import { ProductPhoto } from "@/components/lot/ProductPhoto";

import { useActionState, useMemo, useState } from "react";
import { placeOrder } from "@/app/actions/orders";
import { SubmitButton } from "@/components/SubmitButton";
import { estimateShipments, freightTotal, type ShipLine } from "@/lib/shipping";
import { CountrySelect } from "@/components/CountrySelect";
import { NextIcon } from "@/components/Icons";
import { PaymentSelect, type PaymentOption } from "@/components/checkout/PaymentSelect";
import { useI18n } from "@/i18n/client";
import { translateMessage } from "@/i18n/config";
import type { CheckoutCustomField, CheckoutFieldSetting, PaymentIcon } from "@/lib/settings-schema";

type Item = {
  id: string; slug: string; title: string; hue: number; img: string; sellerId: string; sellerName: string;
  lotSize: string; condition: string; units: number; quantity: number; unitCents: number;
};
type Defaults = { shipName: string; shipAddress: string; shipCity: string; shipRegion: string; shipPostal: string; shipCountry: string; phone: string };

function usd(c: number) {
  return new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", minimumFractionDigits: 2 }).format(c / 100);
}

/** What the checkout page passes in from Admin → Site settings → Checkout (enabled methods only, in order). */
export type CheckoutConfig = {
  paymentTitle: string;
  methods: { id: string; name: string; description: string; icon: PaymentIcon; logo: string }[];
  fields: { phone: CheckoutFieldSetting; poNumber: CheckoutFieldSetting; notes: CheckoutFieldSetting };
  customFields: CheckoutCustomField[];
};

function Step({ n, title, children, aside, className = "" }: { n: number; title: string; children: React.ReactNode; aside?: React.ReactNode; className?: string }) {
  return (
    <section className={`card min-w-0 p-4 sm:p-6 ${className}`}>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-x-3 gap-y-1">
        <h2 className="flex items-center gap-3 font-display text-lg font-bold">
          <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-ink text-sm text-white">{n}</span>
          {title}
        </h2>
        {aside}
      </div>
      {children}
    </section>
  );
}

export function CheckoutForm(props: {
  items: Item[];
  shipLines: ShipLine[];
  subtotalCents: number;
  discountCents: number;
  promoCode: string;
  /** "Promo SAVE10", "Referral reward", … */
  discountLabel?: string;
  pickupAvailable: boolean;
  net30Approved: boolean;
  taxExempt: boolean;
  email: string;
  /** No account: ask for an email for the order confirmation and offer sign-in (optional). */
  guest?: boolean;
  defaults: Defaults;
  config: CheckoutConfig;
}) {
  const { items, shipLines, subtotalCents, discountCents, promoCode, discountLabel, pickupAvailable, net30Approved, taxExempt, email, guest = false, defaults, config } = props;
  const { t, lh } = useI18n();
  const paymentOptions: PaymentOption[] = config.methods.map((m) => ({
    ...m,
    locked: m.id === "NET30" && !net30Approved,
    lockedNote: t("Verify your business to unlock (Account → Business verification)."),
  }));
  const { phone: phoneField, poNumber: poField, notes: notesField } = config.fields;
  const [state, action] = useActionState(placeOrder, undefined);
  const [payment, setPayment] = useState(() => paymentOptions.find((o) => !o.locked)?.id ?? "");

  // Every order ships to the buyer at a flat rate (see src/lib/shipping-policy.ts), so no delivery options are asked.
  const shipments = useMemo(() => estimateShipments(shipLines, { toZip: "", method: "FREIGHT", liftgate: false, residential: false }, subtotalCents), [shipLines, subtotalCents]);
  const freight = freightTotal(shipments);
  const total = subtotalCents - discountCents + freight;
  const bySeller = useMemo(() => {
    const m = new Map<string, Item[]>();
    for (const i of items) m.set(i.sellerId, [...(m.get(i.sellerId) ?? []), i]);
    return [...m.entries()];
  }, [items]);

  return (
    <form action={action} className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1fr)_360px] lg:gap-8 xl:grid-cols-[minmax(0,1fr)_400px]">
      {/* On phones this wrapper dissolves so the order summary can sit just above the final step. */}
      <div className="contents lg:col-start-1 lg:row-start-1 lg:block lg:min-w-0 lg:space-y-5">
        <Step n={1} title={t("Delivery address")} aside={guest ? undefined : <span className="min-w-0 break-all text-xs text-muted">{email}</span>}>
          {guest && (
            <div className="mb-5 space-y-3 border-b border-line pb-5">
              <p className="rounded-lg bg-sand/60 px-3 py-2 text-sm">
                {t("You're checking out as a guest. No account needed.")}{" "}
                <a href={lh("/login?next=/checkout")} className="font-semibold text-signal-dark hover:underline">{t("Have an account? Sign in")}</a>
              </p>
              <div>
                <label className="label" htmlFor="checkout-email">{t("Email")}</label>
                <input id="checkout-email" name="email" type="email" defaultValue={email} className="input" required autoComplete="email" />
                <p className="mt-1 text-xs text-muted">{t("We send your order confirmation and updates here.")}</p>
              </div>
            </div>
          )}
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2"><label className="label" htmlFor="shipName">{t("Business / receiving name")}</label><input id="shipName" name="shipName" defaultValue={defaults.shipName} className="input" required autoComplete="organization" /></div>
            <div className="sm:col-span-2"><label className="label" htmlFor="shipAddress">{t("Street address")}</label><input id="shipAddress" name="shipAddress" defaultValue={defaults.shipAddress} className="input" required autoComplete="street-address" /></div>
            <div><label className="label" htmlFor="shipCity">{t("City")}</label><input id="shipCity" name="shipCity" defaultValue={defaults.shipCity} className="input" required autoComplete="address-level2" /></div>
            <div><label className="label" htmlFor="shipRegion">{t("State / province / region")}</label><input id="shipRegion" name="shipRegion" defaultValue={defaults.shipRegion} className="input" required autoComplete="address-level1" /></div>
            <div><label className="label" htmlFor="shipPostal">{t("ZIP / postal code")}</label><input id="shipPostal" name="shipPostal" defaultValue={defaults.shipPostal} className="input" required autoComplete="postal-code" /></div>
            <div><label className="label" htmlFor="shipCountry">{t("Country")}</label><CountrySelect defaultValue={defaults.shipCountry} required /></div>
          </div>
          <input type="hidden" name="deliveryMethod" value="FREIGHT" />
        </Step>

        <Step n={2} title={config.paymentTitle}>
          <PaymentSelect name="paymentMethod" options={paymentOptions} value={payment} onChange={setPayment} />
          <div className="mt-4 rounded-xl bg-sand/60 p-4 text-sm leading-relaxed text-ink/80" role="note">
            <p className="font-semibold text-ink">{t("Payment instructions")}</p>
            <p className="mt-2">{t("After you place your order, we will email you instructions for paying with {method}. Use your order number as the payment reference.", { method: paymentOptions.find(option => option.id === payment)?.name ?? t("your selected payment method") })}</p>
            <p className="mt-2">{t("Your order will ship after our team confirms that payment has been received. We will send your shipping and tracking details when your order is dispatched.")}</p>
          </div>
          {paymentOptions.some((o) => o.locked) && (
            <a href={lh("/account/verification")} className="mt-2 inline-block text-xs font-semibold text-signal-dark hover:underline">{t("Verify your business to unlock Net 30 terms")}<NextIcon /></a>
          )}
          {(poField.show || phoneField.show) && (
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              {poField.show && (
                <div><label className="label" htmlFor="poNumber">{poField.label}</label><input id="poNumber" name="poNumber" maxLength={40} required={poField.required} placeholder={poField.placeholder || undefined} className="input" /></div>
              )}
              {phoneField.show && (
                <div><label className="label" htmlFor="phone">{phoneField.label}</label><input id="phone" name="phone" defaultValue={defaults.phone} required={phoneField.required} placeholder={phoneField.placeholder || undefined} className="input" inputMode="tel" autoComplete="tel" /></div>
              )}
            </div>
          )}
          {config.customFields.length > 0 && (
            <div className="mt-4 grid gap-4 sm:grid-cols-2">
              {config.customFields.map((cf) => (
                <div key={cf.id} className={cf.type === "textarea" ? "sm:col-span-2" : ""}>
                  <label className="label" htmlFor={`cf_${cf.id}`}>{cf.label}</label>
                  {cf.type === "textarea" ? (
                    <textarea id={`cf_${cf.id}`} name={`cf_${cf.id}`} rows={2} maxLength={500} required={cf.required} placeholder={cf.placeholder || undefined} className="input" />
                  ) : (
                    <input id={`cf_${cf.id}`} name={`cf_${cf.id}`} maxLength={200} required={cf.required} placeholder={cf.placeholder || undefined} className="input" />
                  )}
                </div>
              ))}
            </div>
          )}
          {notesField.show && (
            <div className="mt-4"><label className="label" htmlFor="notes">{notesField.label}</label><textarea id="notes" name="notes" rows={2} maxLength={500} required={notesField.required} className="input" placeholder={notesField.placeholder || undefined} /></div>
          )}
        </Step>

        <Step n={3} title={t("Review & place order")} className="max-lg:order-last">
          <label className="flex items-start gap-3 text-sm">
            <input type="checkbox" name="terms" required className="mt-1 h-4 w-4 shrink-0 accent-signal" />
            <span>
              {t("I understand liquidation lots are sold as-is according to their condition grade, manifests may vary slightly, and I agree to the")}{" "}
              <a href={lh("/legal/terms")} target="_blank" className="font-semibold text-signal-dark underline">{t("Terms")}</a> {t("and")}{" "}
              <a href={lh("/legal/returns-and-disputes")} target="_blank" className="font-semibold text-signal-dark underline">{t("Return & Refund Policy")}</a>.
            </span>
          </label>
          {state?.error && <p className="mt-4 rounded-lg bg-rust/10 p-3 text-sm font-medium text-rust">{translateMessage(state.error, t)}</p>}
          <div className="mt-5 lg:hidden">
            <SubmitButton className="btn-primary w-full py-3 text-base" pendingText={t("Placing order…")}>{t("Place order")} · {usd(total)}</SubmitButton>
          </div>
        </Step>
      </div>

      {/* Summary */}
      <aside className="h-fit min-w-0 space-y-4 lg:col-start-2 lg:row-start-1 lg:[@media(min-height:560px)]:sticky lg:[@media(min-height:560px)]:top-[148px] lg:[@media(min-height:560px)]:max-h-[calc(100dvh-164px)] lg:[@media(min-height:560px)]:overflow-y-auto lg:[@media(min-height:560px)]:overscroll-contain">
        <div className="card overflow-hidden">
          <div className="bg-sand/50 px-4 py-3 sm:px-5">
            <h2 className="font-display font-bold">{t("Order summary")}</h2>
            <p className="text-xs text-muted">{t(items.length === 1 && items[0].quantity === 1 ? "{n} lot" : "{n} lots", { n: items.reduce((a, i) => a + i.quantity, 0) })}</p>
          </div>
          <div className="max-h-80 overflow-y-auto">
            {bySeller.map(([sid, list]) => (
              <div key={sid} className="px-4 py-3 sm:px-5">
                
                {list.map((i) => (
                  <div key={i.id} className="flex gap-3 py-1.5">
                    <div className="h-12 w-16 shrink-0 overflow-hidden rounded-md"><ProductPhoto src={i.img} alt="" width={64} height={48} loading="lazy" decoding="async" className="h-full w-full object-cover" /></div>
                    <div className="min-w-0 flex-1 text-sm">
                      <p className="line-clamp-2 font-medium leading-snug">{i.title}</p>
                      <p className="text-xs text-muted">{i.quantity > 1 ? `${i.quantity} × ` : ""}{t("{n} units", { n: i.units.toLocaleString() })}</p>
                    </div>
                    <p className="shrink-0 text-sm font-semibold">{usd(i.unitCents * i.quantity)}</p>
                  </div>
                ))}
              </div>
            ))}
          </div>
          <dl className="space-y-2 px-4 py-4 text-sm sm:px-5">
            <div className="flex justify-between"><dt>{t("Subtotal")}</dt><dd>{usd(subtotalCents)}</dd></div>
            {discountCents > 0 && <div className="flex justify-between text-moss"><dt>{translateMessage(t(discountLabel || `Promo ${promoCode}`), t)}</dt><dd>−{usd(discountCents)}</dd></div>}
            <div className="flex justify-between"><dt>{t("Shipping")}</dt><dd>{freight ? usd(freight) : t("Free")}</dd></div>
            <div className="flex justify-between gap-3"><dt>{t("Sales tax")}</dt><dd className="text-right">{t(taxExempt ? "Exempt (certificate on file)" : "Calculated on invoice")}</dd></div>
            <div className="flex justify-between pt-3 text-base font-bold"><dt>{t("Total")}</dt><dd className="font-display text-xl">{usd(total)}</dd></div>
          </dl>
          <div className="hidden p-5 lg:block">
            <SubmitButton className="btn-primary w-full py-3 text-base" pendingText={t("Placing order…")}>{t("Place order")}</SubmitButton>
            <p className="mt-2 text-center text-[11px] text-muted">{t("You'll be able to track your shipment from your orders page.")}</p>
          </div>
        </div>
        <div className="rounded-2xl bg-sand/60 p-4 text-xs text-ink/75">
          <p className="font-semibold text-ink">{t("Buyer protection")}</p>
          <p className="mt-1">{t("If the order doesn't match its written listing in a material way, contact us within 15 days of pickup or delivery (60 days for orders placed November 1 through December 31 each year) with photos. See our Return & Refund Policy.")}</p>
        </div>
      </aside>
    </form>
  );
}
