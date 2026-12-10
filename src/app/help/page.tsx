import Link from "next/link";
import { HELP_TOPICS } from "@/content/help";
import { getHelpArticles } from "@/lib/content";
import { blocksText } from "@/lib/blocks";
import { JsonLd, listPageJsonLd, pageMetadata } from "@/lib/seo";
import { getI18n } from "@/i18n/server";
import { PageHero } from "@/components/content/PageHero";

// Help searches (?q=) canonicalise to /help and are kept out of the index.
export async function generateMetadata({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const { q } = await searchParams;
  return pageMetadata({
    title: "Help center",
    description:
      "Answers on ordering, payment, condition grades, delivery, manifest discrepancies and managing your account.",
    path: "/help",
    noIndex: !!q?.trim(),
  });
}

export default async function HelpCenter({ searchParams }: { searchParams: Promise<{ q?: string }> }) {
  const { q = "" } = await searchParams;
  const term = q.trim().toLowerCase();
  const articles = await getHelpArticles();
  const { t, lh } = await getI18n();
  const results = term ? articles.filter((a) => [a.title, a.excerpt, blocksText(a.blocks)].join(" ").toLowerCase().includes(term)) : [];
  // Built-in topics first, then any new categories created in the editor.
  const topics: { key: string; blurb: string }[] = [
    ...HELP_TOPICS.map((h) => ({ key: t(h.key), blurb: t(h.blurb) })),
    ...[...new Set(articles.map((a) => a.category ?? ""))].filter((c) => c && !HELP_TOPICS.some((h) => t(h.key) === c)).map((key) => ({ key, blurb: "" })),
    ...(articles.some((a) => !a.category) ? [{ key: "", blurb: "" }] : []),
  ];
  return (
    <>
      <JsonLd data={listPageJsonLd(t("Help center"), lh("/help"), articles.map((a) => ({ name: a.title, path: lh(`/help/${a.slug}`) })))} />
      <PageHero bg="aisleTeam" align="center" eyebrow={t("Help center")} title={t("How can we help?")}>
        <form className="mx-auto max-w-xl">
          <input name="q" type="search" aria-label={t("Search help articles")} defaultValue={q} placeholder={t("Search: shipping, payments, promo codes…")} className="input rounded-full border-white/40 py-3.5 text-base text-ink shadow-[0_10px_30px_rgba(0,0,0,0.18)]" />
        </form>
      </PageHero>
      <div className="container-pp py-10 sm:py-12">
        {term ? (
          <section className="mx-auto max-w-3xl">
            <h2 className="mb-4 break-words font-display text-xl font-bold">{t(results.length === 1 ? "{n} result for “{q}”" : "{n} results for “{q}”", { n: results.length, q })}</h2>
            <ul className="card">
              {results.map((a) => (
                <li key={a.slug}><Link href={lh(`/help/${a.slug}`)} className="block p-4 hover:bg-sand/40"><span className="font-semibold">{a.title}</span><span className="block text-sm text-muted">{a.excerpt}</span></Link></li>
              ))}
              {results.length === 0 && <li className="p-6 text-center text-sm text-muted">{t("Nothing found.")} <Link href={lh("/contact")} className="font-semibold text-signal-dark">{t("Contact support")}</Link></li>}
            </ul>
          </section>
        ) : (
          <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
            {topics.map((topic) => (
              <section key={topic.key || "more"} className="card min-w-0 p-5 sm:p-6">
                <h2 className="font-display text-xl font-bold">{topic.key || t("More help")}</h2>
                {topic.blurb ? <p className="mb-3 text-sm text-muted">{topic.blurb}</p> : <div className="mb-3" />}
                <ul className="space-y-2 text-sm">
                  {articles.filter((a) => (a.category ?? "") === topic.key).map((a) => (
                    <li key={a.slug}><Link href={lh(`/help/${a.slug}`)} className="inline-block py-0.5 font-medium hover:text-signal-dark hover:underline">{a.title}</Link></li>
                  ))}
                </ul>
              </section>
            ))}
          </div>
        )}
        <div className="mt-12 rounded-2xl bg-ink p-6 text-center text-white sm:p-8">
          <p className="font-display text-xl font-bold">{t("Can't find an answer?")}</p>
          <p className="text-sm text-white/70">{t("Our support team replies within one business day.")}</p>
          <Link href={lh("/contact")} className="btn-primary mt-4">{t("Contact support")}</Link>
        </div>
      </div>
    </>
  );
}
