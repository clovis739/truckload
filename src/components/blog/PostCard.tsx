import Link from "next/link";
import type { Article } from "@/content/types";
import type { ContentArticle } from "@/lib/content";
import { SiteImage } from "@/components/content/SiteImage";
import { authorOf, categorySlug, formatDate, postCover, postReadMins } from "@/lib/blog";
import { NextIcon } from "@/components/Icons";
import { getI18n } from "@/i18n/server";

/** Whole card is one link to the post. Category chip is text (not a nested link) to keep markup valid. */
export async function PostCard({ post, size = "md" }: { post: Article & Partial<Pick<ContentArticle, "meta" | "blocks">>; size?: "sm" | "md" | "lg" }) {
  const cover = postCover(post);
  const mins = postReadMins(post);
  const { t, lh, locale } = await getI18n();
  const href = lh(`/blog/${post.slug}`);
  const date = formatDate(post.date, "medium", locale);
  if (size === "lg") {
    return (
      <Link href={href} className="group card grid overflow-hidden transition hover:-translate-y-0.5 md:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)]">
        <div className="pp-img h-full min-h-56"><SiteImage src={cover} width={900} priority sizes="(max-width: 768px) 100vw, 55vw" className="h-full min-h-56 w-full" /></div>
        <div className="flex min-w-0 flex-col justify-center p-5 sm:p-8">
          <div className="mb-3 flex items-center gap-2 text-xs">
            <span className="rounded-full bg-navy px-2.5 py-1 text-[10px] font-medium uppercase tracking-[0.06em] text-white">{t("Featured")}</span>
            <span className="uppercase tracking-[0.04em] text-muted">{t(post.category ?? "")}</span>
          </div>
          <h2 className="text-2xl font-bold leading-tight tracking-[-0.025em] text-ink group-hover:text-signal-dark sm:text-[32px]">{post.title}</h2>
          <p className="mt-3 font-light text-muted">{post.excerpt}</p>
          <p className="mt-5 text-xs text-muted">{authorOf(post).name} · {date} · {t("{n} min read", { n: mins })}</p>
          <span className="mt-5 inline-flex w-fit items-center gap-1 text-signal">{t("Read article")} <NextIcon /></span>
        </div>
      </Link>
    );
  }
  if (size === "sm") {
    return (
      <Link href={href} className="group flex gap-3 rounded-xl p-2 transition hover:bg-sand/60">
        <div className="pp-img h-16 w-20 shrink-0 rounded-lg"><SiteImage src={cover} width={80} ratio={5 / 4} sizes="80px" className="h-full w-full" /></div>
        <div className="min-w-0">
          <p className="line-clamp-2 text-sm font-semibold leading-snug group-hover:text-signal-dark">{post.title}</p>
          <p className="mt-1 text-xs text-muted">{date} · {t("{n} min", { n: mins })}</p>
        </div>
      </Link>
    );
  }
  return (
    <Link href={href} className="group card flex flex-col overflow-hidden transition hover:-translate-y-0.5">
      <div className="pp-img">
        <SiteImage src={cover} width={560} ratio={16 / 9} sizes="(max-width: 640px) 100vw, (max-width: 768px) 50vw, 33vw" className="aspect-[16/9] w-full" />
        <span className="absolute left-3 top-3 rounded-full bg-white/95 px-2.5 py-1 text-[10px] font-medium uppercase tracking-[0.06em] text-ink" data-cat={categorySlug(post.category ?? "")}>{t(post.category ?? "")}</span>
      </div>
      <div className="flex flex-1 flex-col p-5">
        <h3 className="text-lg font-semibold leading-snug text-ink group-hover:text-signal-dark">{post.title}</h3>
        <p className="mt-2 line-clamp-3 text-sm font-light text-muted">{post.excerpt}</p>
        <div className="mt-auto flex items-center justify-between gap-3 border-t border-line pt-3 mt-4 text-xs text-muted">
          <span>{date} · {t("{n} min read", { n: mins })}</span>
          <span className="text-sm text-signal transition group-hover:translate-x-1">{t("Read")}<NextIcon /></span>
        </div>
      </div>
    </Link>
  );
}
