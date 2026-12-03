import Link from "next/link";
import {
  ArrowRight, BadgeCheck, CheckCircle2, ClipboardList, CreditCard, FileText, Globe2, Mail, MessageCircle, Package,
  RotateCcw, ShieldCheck, Tag, Truck, UserX, type LucideIcon,
} from "lucide-react";
import { money } from "@/lib/format";
import { getI18n } from "@/i18n/server";

/**
 * About page "Buying with us, at a glance": a CSS phone mockup of an order being tracked, floating chips around it,
 * and a grid of quick-fact chips. Everything shown comes from how the store actually works (flat $100 shipping,
 * manifests, guest checkout, the enabled payment methods and the minimum order), so it doubles as a cheat sheet.
 */
export async function AboutGlanceSection({ brand, payments, minOrderCents }: { brand: string; payments: string[]; minOrderCents: number }) {
  const { t, lh } = await getI18n();
  const pay = payments.slice(0, 3);

  const facts: { icon: LucideIcon; title: string; text: string }[] = [
    { icon: Tag, title: t("Fixed prices"), text: t("The price you see is the price you pay. No bidding.") },
    { icon: FileText, title: t("Manifest on every lot"), text: t("Check what's inside before you buy.") },
    { icon: Truck, title: t("$100 flat shipping"), text: t("One fee per order, delivered across the US.") },
    { icon: UserX, title: t("No account needed"), text: t("Check out as a guest with just your email.") },
    { icon: CreditCard, title: t("Simple payment"), text: pay.length ? pay.join(" · ") : t("Payment options are shown at checkout.") },
    { icon: RotateCcw, title: t("15-day returns"), text: t("Problems with a lot? Our team makes it right.") },
  ];

  const steps: { label: string; note: string; done: boolean }[] = [
    { label: t("Order placed"), note: t("Confirmation emailed"), done: true },
    { label: t("Confirmed"), note: t("Within one business day"), done: true },
    { label: t("Shipped"), note: t("Tracking number added"), done: false },
    { label: t("Delivered"), note: t("2–8 business days"), done: false },
  ];

  return (
    <section className="relative overflow-hidden bg-sand/60">
      <div aria-hidden className="pointer-events-none absolute inset-0 bg-[radial-gradient(45%_60%_at_85%_40%,rgba(63,114,229,0.14),transparent_70%)]" />
      <div className="container-pp relative grid grid-cols-1 items-center gap-12 py-14 sm:py-20 lg:grid-cols-[minmax(0,1.1fr)_minmax(0,0.9fr)] lg:gap-16">
        {/* Copy + fact chips */}
        <div className="min-w-0">
          <p className="eyebrow"><ClipboardList aria-hidden className="mr-1.5 h-3.5 w-3.5" />{t("At a glance")}</p>
          <h2 className="h-section mt-4">{t("Buying from {brand}, in a nutshell", { brand })}</h2>
          <p className="mt-3 max-w-xl font-light text-muted sm:text-[17px]">
            {t("Everything you need to know before your first order, from price to delivery.")}
          </p>

          <ul className="mt-7 grid grid-cols-1 gap-3 min-[480px]:grid-cols-2">
            {facts.map((f) => (
              <li key={f.title} className="flex min-w-0 items-start gap-3 rounded-2xl border border-line bg-white p-4 shadow-[0_1px_2px_rgba(0,55,112,0.05)]">
                <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-tint"><f.icon aria-hidden className="h-4 w-4 text-signal-dark" /></span>
                <span className="min-w-0">
                  <span className="block text-sm font-semibold text-ink">{f.title}</span>
                  <span className="mt-0.5 block text-[13px] leading-snug text-muted">{f.text}</span>
                </span>
              </li>
            ))}
          </ul>

          <div className="mt-6 flex flex-wrap gap-2">
            {[
              [Globe2, t("Online only")],
              [ShieldCheck, t("Secure checkout")],
              ...(minOrderCents > 0 ? [[Package, t("{amount} minimum order", { amount: money(minOrderCents) })] as const] : []),
            ].map(([Icon, label]) => (
              <span key={label as string} className="inline-flex items-center gap-1.5 rounded-full bg-navy/5 px-3.5 py-1.5 text-[13px] font-medium text-ink">
                <Icon aria-hidden className="h-4 w-4 text-signal" />{label as string}
              </span>
            ))}
          </div>

          <div className="mt-8 flex flex-wrap items-center gap-3">
            <Link href={lh("/lots")} className="group inline-flex h-[52px] items-center gap-3 rounded-full border border-line bg-white py-1 pl-1 pr-6 text-base font-semibold text-ink transition-colors hover:border-signal">
              <span className="grid h-11 w-11 place-items-center rounded-full bg-signal text-white transition-transform group-hover:translate-x-0.5"><ArrowRight aria-hidden className="h-5 w-5" /></span>
              {t("Browse inventory")}
            </Link>
            <Link href={lh("/how-to-buy")} className="inline-flex min-h-11 items-center px-2 text-sm font-semibold text-signal-dark hover:underline">{t("How to order")}</Link>
          </div>
        </div>

        {/* Phone mockup: order tracking */}
        <div className="relative mx-auto w-full max-w-[290px] px-2 sm:px-0">
          <div aria-hidden className="absolute -inset-8 rounded-[3rem] bg-linear-to-br from-tint via-white/0 to-signal/10 blur-2xl" />
          <div className="pp-mock pp-mock-a relative rounded-[2.6rem] bg-ink p-2.5 shadow-[0_30px_60px_rgba(0,32,95,0.25),0_10px_20px_rgba(0,32,95,0.12)] ring-1 ring-white/10">
            <div className="relative overflow-hidden rounded-[2.1rem] bg-white" role="img" aria-label={t("An order being tracked on a phone: placed, confirmed, then shipped and delivered with $100 flat shipping.")}>
              <div className="relative flex h-8 items-center justify-between px-6 text-[10px] font-semibold text-ink">
                <span>9:41</span>
                <span aria-hidden className="absolute left-1/2 top-1.5 h-5 w-20 -translate-x-1/2 rounded-full bg-ink" />
                <span className="h-2 w-3.5 rounded-[2px] border border-ink/70" />
              </div>
              <div className="px-4 pb-1 pt-1">
                <p className="text-[10px] font-medium uppercase tracking-[0.08em] text-muted">{t("Order")} PP-7KX2</p>
                <p className="text-[15px] font-extrabold tracking-[-0.03em] text-ink">{t("Your order is confirmed")}</p>
              </div>

              {/* Item */}
              <div className="mx-4 mt-2 flex items-center gap-2.5 rounded-xl border border-line p-2">
                <span className="grid h-10 w-10 shrink-0 place-items-center rounded-lg bg-tint"><Package aria-hidden className="h-5 w-5 text-signal-dark" /></span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[11px] font-semibold text-ink">{t("Mixed general merchandise pallet")}</span>
                  <span className="block text-[9px] text-muted">{t("Manifest attached")} · 1 {t("pallet")}</span>
                </span>
              </div>

              {/* Timeline */}
              <ol className="mx-4 mt-3 space-y-0">
                {steps.map((s, i) => (
                  <li key={s.label} className="relative flex gap-2.5 pb-3 last:pb-0">
                    {i < steps.length - 1 && <span aria-hidden className={`absolute left-[7px] top-4 h-[calc(100%-12px)] w-0.5 ${s.done && steps[i + 1].done ? "bg-signal" : "bg-line"}`} />}
                    {s.done
                      ? <CheckCircle2 aria-hidden className="relative h-4 w-4 shrink-0 fill-signal text-white" />
                      : <span aria-hidden className="relative mt-0.5 h-3.5 w-3.5 shrink-0 rounded-full border-2 border-line bg-white" />}
                    <span className="min-w-0">
                      <span className={`block text-[11px] font-semibold ${s.done ? "text-ink" : "text-muted"}`}>{s.label}</span>
                      <span className="block text-[9px] text-muted">{s.note}</span>
                    </span>
                  </li>
                ))}
              </ol>

              {/* Totals */}
              <div className="mx-4 mt-3 space-y-1 rounded-xl bg-sand/70 p-2.5 text-[10px]">
                <div className="flex justify-between text-ink/80"><span>{t("Shipping")}</span><span className="font-semibold text-ink">$100.00</span></div>
                <div className="flex justify-between text-ink/80"><span>{t("Delivery")}</span><span className="font-semibold text-ink">{t("Liftgate included")}</span></div>
              </div>

              {/* Help bar */}
              <div className="mx-4 mb-5 mt-3 grid grid-cols-2 gap-1.5">
                <span className="flex items-center justify-center gap-1 rounded-full bg-navy py-1.5 text-[9px] font-semibold text-white"><MessageCircle aria-hidden className="h-3 w-3" />{t("Chat with us")}</span>
                <span className="flex items-center justify-center gap-1 rounded-full border border-line py-1.5 text-[9px] font-semibold text-ink"><Mail aria-hidden className="h-3 w-3" />{t("Email updates")}</span>
              </div>
              <span aria-hidden className="absolute bottom-1.5 left-1/2 h-1 w-24 -translate-x-1/2 rounded-full bg-ink/80" />
            </div>
          </div>

          {/* Floating chips (decorative; the same facts are listed beside the phone) */}
          <div aria-hidden className="pp-mock pp-mock-b absolute -left-6 top-20 hidden items-center gap-2 rounded-full bg-white px-3 py-2 text-[11px] font-semibold text-ink shadow-[0_10px_30px_rgba(0,55,112,0.16)] sm:inline-flex lg:-left-12">
            <span className="grid h-5 w-5 place-items-center rounded-full bg-moss text-white"><BadgeCheck className="h-3 w-3" /></span>
            {t("Condition graded")}
          </div>
          <div aria-hidden className="pp-mock pp-mock-c absolute -right-5 bottom-28 hidden items-center gap-2 rounded-full bg-white px-3 py-2 text-[11px] font-semibold text-ink shadow-[0_10px_30px_rgba(0,55,112,0.16)] sm:inline-flex lg:-right-10">
            <span className="grid h-5 w-5 place-items-center rounded-full bg-signal text-white"><Truck className="h-3 w-3" /></span>
            {t("$100 flat shipping")}
          </div>
        </div>
      </div>
    </section>
  );
}
