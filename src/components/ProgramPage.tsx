import { FaqAccordion } from "@/components/content/FaqAccordion";
import { InquiryForm } from "./InquiryForm";
import { PageHero } from "@/components/content/PageHero";
import { JsonLd } from "./JsonLd";
import { faqJsonLd } from "@/lib/seo";
import { getBrand } from "@/lib/brand";
import { rebrandDeep } from "@/lib/settings-schema";
import { getI18n } from "@/i18n/server";
import { translateDeep } from "@/i18n/config";
import { getDictionary } from "@/i18n/server";

type Topic = "PRO" | "VOLUME" | "AFFILIATE" | "EVENTS" | "INTEGRATIONS";

function ProgramPageView({
  eyebrow,
  title,
  lead,
  hue: _hue,
  bg = "heroWarehouse",
  benefits,
  steps,
  faqs,
  topic,
  formTitle,
  formCta,
  bodyLabel,
  extra,
  labels = { how: "How it works", questions: "Questions", body: "Tell us about your business" },
}: {
  eyebrow: string;
  title: string;
  lead: string;
  /** Kept for compatibility with existing callers; the hero now uses `bg`. */
  hue: number;
  /** Hero background image ref (stock key, media URL or https URL). */
  bg?: string;
  benefits: [string, string][];
  steps?: string[];
  faqs?: [string, string][];
  topic: Topic;
  formTitle: string;
  formCta: string;
  bodyLabel?: string;
  extra?: React.ReactNode;
  labels?: { how: string; questions: string; body: string };
}) {
  return (
    <>
      {faqs && <JsonLd data={faqJsonLd(faqs.map(([q, a]) => ({ q, a })))} />}
      <PageHero
        bg={bg}
        eyebrow={eyebrow}
        title={title}
        subtitle={lead}
        aside={
          <div className="rounded-2xl border border-white/15 bg-white/10 p-5 backdrop-blur-md sm:p-6">
            <p className="mb-4 font-display text-lg font-bold">{formTitle}</p>
            <InquiryForm topic={topic} dark submitLabel={formCta} bodyLabel={bodyLabel ?? labels.body} />
          </div>
        }
      />
      <section className="container-pp py-10 sm:py-14">
        <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {benefits.map(([t, d]) => (
            <div key={t} className="card p-5">
              <p className="font-display text-lg font-bold">{t}</p>
              <p className="mt-1 text-sm text-muted">{d}</p>
            </div>
          ))}
        </div>
        {extra}
        {steps && (
          <div className="mt-14">
            <h2 className="mb-5 font-display text-2xl font-bold">{labels.how}</h2>
            <ol className="grid gap-4 md:grid-cols-3">
              {steps.map((s, i) => (
                <li key={s} className="flex gap-3 rounded-2xl bg-sand/70 p-5">
                  <span className="font-display text-2xl font-bold text-signal">{i + 1}</span>
                  <span className="text-sm">{s}</span>
                </li>
              ))}
            </ol>
          </div>
        )}
        {faqs && (
          <div className="mt-14 max-w-3xl">
            <h2 className="mb-4 font-display text-2xl font-bold">{labels.questions}</h2>
            <FaqAccordion items={faqs.map(([q, a]) => ({ q, a }))} defaultOpen={null} className="" />
          </div>
        )}
      </section>
    </>
  );
}

/** Program pages (Pro, Volume buyers, Affiliates, Events, Integrations): text follows the business name. */
export async function ProgramPage(props: Parameters<typeof ProgramPageView>[0]) {
  const { extra, ...rest } = props;
  const [brand, dict, { t }] = await Promise.all([getBrand(), getDictionary(), getI18n()]);
  return <ProgramPageView {...translateDeep(rebrandDeep(rest, brand), dict)} extra={extra} labels={{ how: t("How it works"), questions: t("Questions"), body: t("Tell us about your business") }} />;
}
