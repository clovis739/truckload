import Link from "next/link";
import { ArrowRight, Globe2, Mail, MessageCircle, Phone, Truck } from "lucide-react";
import { Logo } from "./Logo";
import { InquiryForm } from "./InquiryForm";
import { SmartLink } from "./NavDropdown";
import { LanguageSwitcher } from "./LanguageSwitcher";
import { SocialLinks, telHref, whatsappHref } from "./ContactDetails";
import { getSettings } from "@/lib/settings";
import { getI18n } from "@/i18n/server";

/**
 * Site footer (navy): a call-to-action strip, then brand + blurb, the link columns and a "Talk to sales"
 * contact card (online only: no address, hours or visits), an oversized watermark of the brand name, and the legal bar.
 * Wording and links: Admin → Site settings → Navigation (footer columns, blurb, legal links) and Business profile.
 */
export async function Footer() {
  const [{ navigation, business: b }, { t, lh }] = await Promise.all([getSettings(), getI18n()]);
  const legalLinks = navigation.legalLinks;
  // Watermark: the name without a trailing descriptor ("Prime Source Liquidation" → "Prime Source").
  const watermark = (b.name || "").replace(/\s+(liquidation|liquidators|wholesale)$/i, "").trim();
  const year = new Date().getFullYear();

  const contactRows: { icon: typeof Phone; label: string; value: string; href: string }[] = [];
  if (b.phone) contactRows.push({ icon: Phone, label: t("Phone"), value: b.phone, href: telHref(b.phone) });
  if (b.whatsapp) contactRows.push({ icon: MessageCircle, label: "WhatsApp", value: b.whatsapp, href: whatsappHref(b.whatsapp) });
  if (b.email) contactRows.push({ icon: Mail, label: t("Email"), value: b.email, href: `mailto:${b.email}` });
  if (b.salesEmail && b.salesEmail !== b.email) contactRows.push({ icon: Mail, label: t("Sales"), value: b.salesEmail, href: `mailto:${b.salesEmail}` });

  return (
    <footer className="relative mt-12 overflow-hidden bg-navy text-white">
      <div aria-hidden className="pointer-events-none absolute inset-0 bg-[radial-gradient(50%_60%_at_100%_0%,rgba(63,114,229,0.35),transparent_70%),radial-gradient(40%_50%_at_0%_100%,rgba(63,114,229,0.18),transparent_70%)]" />

      <div className="container-pp relative">
        {/* CTA strip */}
        <div className="flex flex-col gap-6 border-b border-white/10 py-10 sm:py-12 lg:flex-row lg:items-center lg:justify-between">
          <div className="max-w-2xl">
            <p className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1 text-[11px] font-medium uppercase tracking-[0.08em] text-[#cfe0ff]">
              <Truck aria-hidden className="h-3.5 w-3.5" /> {t("Truckload deals")}
            </p>
            <h2 className="mt-4 text-balance text-2xl font-bold tracking-[-0.025em] sm:text-3xl lg:text-[34px] lg:leading-[1.15]">
              {t("Full truckloads and pallets of liquidation stock, at fixed prices.")}
            </h2>
          </div>
          <div className="flex flex-wrap gap-3">
            <Link href={lh("/truckloads")} className="group inline-flex h-12 items-center gap-2 rounded-full bg-white px-6 font-semibold text-navy transition-colors hover:bg-tint">
              {t("Browse truckloads")} <ArrowRight aria-hidden className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
            </Link>
            {b.whatsapp ? (
              <a href={whatsappHref(b.whatsapp)} target="_blank" rel="noopener noreferrer" className="inline-flex h-12 items-center gap-2 rounded-full border border-white/30 px-6 font-semibold text-white transition-colors hover:bg-white/10">
                <MessageCircle aria-hidden className="h-4 w-4" /> {t("WhatsApp Now")}
              </a>
            ) : (
              <Link href={lh("/contact")} className="inline-flex h-12 items-center rounded-full border border-white/30 px-6 font-semibold text-white transition-colors hover:bg-white/10">{t("Contact sales")}</Link>
            )}
          </div>
        </div>

        {/* Main grid */}
        <div className="grid grid-cols-1 gap-10 py-12 sm:grid-cols-2 lg:grid-cols-[minmax(0,1.3fr)_repeat(3,minmax(0,0.8fr))_minmax(0,1.3fr)] lg:gap-8">
          <div className="min-w-0 sm:col-span-2 lg:col-span-1">
            <Link href={lh("/")} className="inline-block text-white" aria-label={t("Home")}>
              <Logo tone="dark" />
            </Link>
            {navigation.footerBlurb && <p className="mt-5 max-w-sm text-sm font-light leading-relaxed text-white/70">{t(navigation.footerBlurb)}</p>}
            <SocialLinks links={b.socialLinks} tone="dark" className="mt-4 -ml-3" />
            <LanguageSwitcher variant="dark" className="mt-6" />
          </div>

          {navigation.footerColumns.map((col) => (
            <nav key={col.title} aria-label={t(col.title)} className="min-w-0">
              <p className="text-xs font-semibold uppercase tracking-[0.14em] text-white/50">{t(col.title)}</p>
              <ul className="mt-4 space-y-1">
                {col.links.map((l, i) => (
                  <li key={`${l.href}-${i}`}>
                    <SmartLink href={l.href} className="inline-flex min-h-9 items-center text-sm text-white/80 transition-colors hover:text-white">{t(l.label)}</SmartLink>
                  </li>
                ))}
              </ul>
            </nav>
          ))}

          {/* Contact card */}
          {contactRows.length > 0 && (
            <div className="min-w-0 sm:col-span-2 lg:col-span-1">
              <div className="rounded-2xl border border-white/10 bg-white/[0.06] p-5 backdrop-blur-sm sm:p-6">
                <p className="text-xs font-semibold uppercase tracking-[0.14em] text-white/50">{t("Talk to sales")}</p>
                <p className="mt-4 flex items-start gap-3 text-sm text-white/75">
                  <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-white/10"><Globe2 aria-hidden className="h-4 w-4 text-[#cfe0ff]" /></span>
                  <span className="pt-0.5 leading-relaxed">{t("Online only. We ship truckloads and pallets across the United States.")}</span>
                </p>
                <ul className="mt-4 space-y-2 border-t border-white/10 pt-4 text-sm">
                  {contactRows.map((r) => (
                    <li key={r.label}>
                      <a href={r.href} className="flex min-w-0 items-center gap-2.5 text-white/80 hover:text-white" {...(r.href.startsWith("https:") ? { target: "_blank", rel: "noopener noreferrer" } : {})}>
                        <r.icon aria-hidden className="h-4 w-4 shrink-0 text-white/50" />
                        <span className="sr-only">{r.label}: </span>
                        <span className="min-w-0 wrap-anywhere">{r.value}</span>
                      </a>
                    </li>
                  ))}
                </ul>
                <Link href={lh("/contact")} className="mt-5 inline-flex items-center gap-1.5 text-sm font-semibold text-[#cfe0ff] hover:text-white">
                  {t("Send us a message")} <ArrowRight aria-hidden className="h-4 w-4" />
                </Link>
              </div>
            </div>
          )}
        </div>
        <section aria-labelledby="footer-newsletter-heading" className="flex flex-col gap-4 border-t border-white/15 py-8 md:flex-row md:items-center md:justify-between md:gap-8">
          <h2 id="footer-newsletter-heading" className="text-balance text-lg font-semibold text-white">{t("The Monday Manifest")}</h2>
          <div className="w-full md:max-w-md">
            <InquiryForm topic="NEWSLETTER" inline dark submitLabel={t("Join")} />
          </div>
        </section>
      </div>

      {/* Oversized brand watermark */}
      {watermark && (
        <div aria-hidden className="pointer-events-none relative -mb-[0.22em] select-none overflow-hidden text-center">
          <p className="whitespace-nowrap bg-linear-to-b from-white/[0.12] to-white/0 bg-clip-text font-display text-[17vw] font-extrabold uppercase leading-none tracking-[-0.05em] text-transparent lg:text-[13vw]">
            {watermark}
          </p>
        </div>
      )}

      {/* Legal bar */}
      <div className="relative border-t border-white/10 bg-navy/60 backdrop-blur-sm">
        <div className="container-pp flex flex-col gap-3 py-5 text-sm text-white/60 sm:flex-row sm:items-center sm:justify-between">
          <span>© {year} {b.name}. {t("All rights reserved.")}</span>
          {legalLinks.length > 0 && (
            <nav aria-label={t("Legal")} className="flex flex-wrap gap-x-5 gap-y-1">
              {legalLinks.map((link, index) => (
                <SmartLink key={`${link.href}-${index}`} href={link.href} className="inline-flex min-h-9 items-center hover:text-white">{t(link.label)}</SmartLink>
              ))}
            </nav>
          )}
        </div>
      </div>
    </footer>
  );
}
