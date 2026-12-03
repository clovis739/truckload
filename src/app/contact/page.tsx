import Link from "next/link";
import { InquiryForm } from "@/components/InquiryForm";
import { JsonLd, pageMetadata, webPageJsonLd } from "@/lib/seo";
import { getPublicStore as getStore } from "@/lib/store";
import { fillTokens, getSetting } from "@/lib/settings";
import { ContactDetails, SocialLinks, hasDirectContact } from "@/components/ContactDetails";
import { GoogleReviews } from "@/components/content/GoogleReviews";
import { SiteImage } from "@/components/content/SiteImage";
import { getI18n } from "@/i18n/server";
import { PageHero } from "@/components/content/PageHero";

/** All wording on this page: Admin → Site settings → Contact page (`contact` settings). Contact facts: `business`. */
export async function generateMetadata() {
  const contact = await getSetting("contact");
  return pageMetadata({ title: contact.seoTitle, description: contact.seoDescription, path: "/contact" });
}

export default async function Contact({ searchParams }: { searchParams: Promise<{ lot?: string }> }) {
  const { lot } = await searchParams;
  const [store, business, contact] = await Promise.all([getStore(), getSetting("business"), getSetting("contact")]);
  const { t, lh } = await getI18n();
  const tokens = { name: business.name || store.name, location: store.location };
  const lotNo = lot?.replace(/[^A-Za-z0-9]/g, "").slice(0, 12).toUpperCase();
  return (
    <>
    <JsonLd data={webPageJsonLd("ContactPage", contact.title, "/contact")} />
    <PageHero bg={business.photos?.[0] || "forklift"} eyebrow={t("Talk to a person")} title={contact.title} subtitle={contact.intro ? fillTokens(contact.intro, tokens) : undefined} />
    <div className="container-pp grid grid-cols-1 gap-8 py-10 sm:py-14 md:grid-cols-2 md:gap-10">
      <div className="min-w-0 space-y-5">
        {contact.tips.length > 0 && (
          <div className="card space-y-3 p-5 text-sm">
            {contact.tips.map((tip, i) => (
              <p key={i}>
                {tip.label && <span className="font-semibold">{tip.label}</span>}
                {tip.text && <> {fillTokens(tip.text, tokens)}</>}
                {tip.linkLabel && tip.href && (
                  <>
                    {" "}
                    {tip.href.startsWith("/") ? (
                      <Link href={lh(tip.href)} className="font-semibold text-signal-dark hover:underline">{tip.linkLabel}</Link>
                    ) : (
                      <a href={tip.href} className="font-semibold text-signal-dark hover:underline" {...(/^https?:/.test(tip.href) ? { target: "_blank", rel: "noopener noreferrer" } : {})}>{tip.linkLabel}</a>
                    )}
                  </>
                )}
              </p>
            ))}
          </div>
        )}
        {(hasDirectContact(business) || business.socialLinks.length > 0) && (
          <div className="card space-y-4 p-5">
            {contact.directTitle && <h2 className="font-display text-lg font-bold">{contact.directTitle}</h2>}
            <ContactDetails business={business} showHours={false} />
            <SocialLinks links={business.socialLinks} />
          </div>
        )}
      </div>
      <div className="card min-w-0 p-5 sm:p-6">
        {lotNo && <p className="mb-4 rounded-lg bg-sand p-3 text-sm">{t("Your question is about")} <strong>{t("Lot #{n}", { n: lotNo })}</strong>.</p>}
        {contact.formTitle && <h2 className="mb-4 font-display text-lg font-bold">{contact.formTitle}</h2>}
        <InquiryForm
          topic="CONTACT"
          submitLabel={contact.submitLabel}
          bodyLabel={contact.bodyLabel}
          defaultBody={lotNo ? `${t("Question about lot #{n}:", { n: lotNo })} ` : ""}
        />
      </div>
    </div>
    {(business.photos ?? []).length > 0 && (
      <section aria-labelledby="business-photos" className="container-pp pb-8">
        <h2 id="business-photos" className="mb-4 font-display text-xl font-bold sm:text-2xl">{contact.photosTitle || t("Our team")}</h2>
        <ul className="grid grid-cols-2 gap-3 md:grid-cols-3">
          {(business.photos ?? []).slice(0, 6).map((src, i) => (
            <li key={src} className={`pp-img rounded-xl bg-sand ${i === 0 ? "col-span-2 md:col-span-2 md:row-span-2" : ""}`}>
              <SiteImage src={src} alt={business.name} width={i === 0 ? 1200 : 600} ratio={3 / 2} sizes={i === 0 ? "(min-width: 768px) 66vw, 100vw" : "(min-width: 768px) 33vw, 50vw"} className="h-full w-full object-cover" />
            </li>
          ))}
        </ul>
      </section>
    )}
    {contact.showReviews && <GoogleReviews business={business} title={contact.reviewsTitle || undefined} className="container-pp py-10 sm:py-12" />}
    </>
  );
}
