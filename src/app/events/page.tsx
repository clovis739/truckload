import Link from "next/link";
import { ProgramPage } from "@/components/ProgramPage";
import { pageMetadata } from "@/lib/seo";
import { getI18n } from "@/i18n/server";

export const generateMetadata = () => pageMetadata({
  title: "Lot Drops: online buying events",
  description:
    "Online buying events where we release batches of manifested truckloads and pallets at once. Join the list to get the dates.",
  path: "/events",
});

export default async function Events() {
  const { t, lh } = await getI18n();
  return (
    <ProgramPage
      eyebrow="Events" title="Lot Drops" hue={330} topic="EVENTS"
      lead="Online buying events where we release a batch of manifested lots at the same time. Join the list and we'll email you the dates."
      formTitle="Get event invites" formCta="Notify me" bodyLabel="What do you buy? (categories, lot sizes)"
      benefits={[
        ["Batch releases", "A group of lots goes live together, so you can plan a full load."],
        ["Manifests first", "Every event lot has its manifest and condition grade on the lot page."],
        ["Freight by ZIP", "Each lot shows a delivery estimate for your ZIP before you order."],
        ["Flat $100 shipping", "One shipping fee per order, so a full load from one drop costs no more to ship."],
      ]}
      extra={
        <div className="mt-14">
          <h2 className="mb-3 font-display text-2xl font-bold">{t("Upcoming")}</h2>
          <p className="card p-5 text-sm text-muted">
            {t("No events are scheduled right now. Join the list above and we'll email you when the next one is set. Questions?")}{" "}
            <Link href={lh("/contact")} className="font-semibold text-signal-dark hover:underline">{t("Contact us")}</Link>.
          </p>
        </div>
      }
    />
  );
}
