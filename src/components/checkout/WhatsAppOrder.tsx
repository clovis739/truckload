import { MessageCircle } from "lucide-react";
import { getI18n } from "@/i18n/server";

export async function WhatsAppOrder({ href }: { href: string | null }) {
  if (!href) return null;
  const { t } = await getI18n();
  return (
    <section className="mb-6 flex flex-col gap-4 rounded-2xl border border-line bg-sand/50 p-5 sm:flex-row sm:items-center sm:justify-between sm:p-6" aria-label={t("Order on WhatsApp")}>
      <div>
        <h2 className="text-lg font-semibold text-ink">{t("Prefer to order on WhatsApp?")}</h2>
        <p className="mt-1 text-sm leading-relaxed text-muted">{t("Skip the form and send your order details directly to our team.")}</p>
      </div>
      <a href={href} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 shrink-0 items-center justify-center gap-2 rounded-full bg-[#0b6b60] px-5 py-3 text-sm font-semibold text-white hover:bg-[#07574e] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0b6b60]">
        <MessageCircle aria-hidden className="h-5 w-5" />{t("Place your order on WhatsApp")}
      </a>
    </section>
  );
}
