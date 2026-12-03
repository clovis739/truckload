import "server-only";
import { currentReturnCopy } from "./return-policy";
import { currentShippingCopy } from "./shipping-copy";
import { currentCommerceCopy } from "./commerce-copy";
import { cache } from "react";
import { cachedPublic, revalidatePath } from "./public-cache";
import { db } from "./db";
import { REMEX_POSTS } from "../content/remex-blog";
import { logAudit, type AuditActor } from "./audit";
import { DEFAULT_BRAND, rebrandDeep } from "./settings-schema";
import {
  CONTENT_TYPES,
  articleToRowData,
  codeContent,
  codeToArticle,
  entryPath,
  rowToArticle,
  type ContentArticle,
  type ContentStatus,
  type ContentType,
} from "./content-model";

export * from "./content-model";

/**
 * DB-backed content with TS fallbacks.
 *
 * Rule: if the DB has ANY ContentEntry of a type (draft or published), that type is served from the DB.
 * REMEX summaries supplement POST entries until imported; DB entries (including drafts) take precedence.
 * Otherwise the TS content in src/content/* is served (so the site works before "Import default content").
 * Public raw content is cached across requests; drafts/previews stay fresh and language is applied per request.
 */

const readTypePresence = cachedPublic(async (type: ContentType): Promise<boolean> =>
  (await db.contentEntry.count({ where: { type } })) > 0, "content-type-presence");
const typeInDb = cache((type: ContentType) => readTypePresence(type).catch(() => false));
const publishedRows = cachedPublic((type: ContentType) => db.contentEntry.findMany({
  where: { type, status: "PUBLISHED" }, orderBy: [{ publishedAt: "desc" }, { updatedAt: "desc" }],
}), "published-content");

const publishedEntry = cachedPublic((type: ContentType, slug: string) => db.contentEntry.findUnique({
  where: { type_slug: { type, slug }, status: "PUBLISHED" },
}), "published-content-entry");
const storedPostSlugs = cachedPublic(() => db.contentEntry.findMany({
  where: { type: "POST" }, select: { slug: true },
}), "stored-post-slugs");

/**
 * Blog posts, guides, help and legal text follow a business rename (see rebrandText in settings-schema).
 * On Spanish pages (/es) guides, help and custom pages come back translated; blog posts and legal pages stay in English.
 */
async function rebrandArticles(list: ContentArticle[], type?: ContentType): Promise<ContentArticle[]> {
  const { getBrand } = await import("./brand");
  const brand = await getBrand();
  const updated = currentCommerceCopy(currentReturnCopy(currentShippingCopy(list)));
  const out = brand === DEFAULT_BRAND ? updated : rebrandDeep(updated, brand);
  if (!type || type === "POST" || type === "LEGAL") return out;
  const { getI18n } = await import("@/i18n/server");
  const { t, locale } = await getI18n();
  if (locale === "en") return out;
  const { localizeArticle } = await import("@/i18n/content");
  return out.map((a) => localizeArticle(a, t, locale));
}

const byDateDesc = (a: ContentArticle, b: ContentArticle) => (b.date ?? "").localeCompare(a.date ?? "");

/**
 * Entries of a type. Default: published only, newest first (by meta.date, then updatedAt).
 * `status: "ALL"` includes drafts (admin lists).
 */
export const listEntries = cache(async (type: ContentType, opts: { status?: ContentStatus | "ALL" } = {}): Promise<ContentArticle[]> => {
  const status = opts.status ?? "PUBLISHED";
  if (!(await typeInDb(type))) {
    return status === "DRAFT" ? [] : rebrandArticles(codeContent(type), type);
  }
  const rows = status === "PUBLISHED" ? await publishedRows(type) : await db.contentEntry.findMany({
    where: { type, ...(status === "ALL" ? {} : { status }) },
    orderBy: [{ publishedAt: "desc" }, { updatedAt: "desc" }],
  });
  if (type === "POST" && status !== "DRAFT") {
    // Include draft slugs too: an editor's unpublished summary must stay unpublished.
    const stored = await storedPostSlugs();
    const slugs = new Set(stored.map((row) => row.slug));
    const additions = REMEX_POSTS.filter((post) => !slugs.has(post.slug)).map((post) => codeToArticle("POST", post));
    return rebrandArticles([...rows.map(rowToArticle), ...additions], type);
  }
  return rebrandArticles(rows.map(rowToArticle), type);
});

/**
 * One entry by slug. Published only unless `preview` (staff previews of drafts — check permissions first).
 * Returns null when missing.
 */
export async function getEntry(type: ContentType, slug: string, opts: { preview?: boolean } = {}): Promise<ContentArticle | null> {
  if (!(await typeInDb(type))) {
    const a = codeContent(type).find((x) => x.slug === slug);
    return a ? (await rebrandArticles([a], type))[0] : null;
  }
  const row = opts.preview ? await db.contentEntry.findUnique({ where: { type_slug: { type, slug } } }) : await publishedEntry(type, slug);
  if (!row) {
    if (type === "POST") {
      const summary = REMEX_POSTS.find((post) => post.slug === slug);
      // A draft row is intentionally absent from publishedEntry; never resurrect it from code.
      const stored = summary && (await storedPostSlugs()).some((post) => post.slug === slug);
      if (summary && !stored) return (await rebrandArticles([codeToArticle("POST", summary)], type))[0];
    }
    return null;
  }
  if (row.status !== "PUBLISHED" && !opts.preview) return null;
  return (await rebrandArticles([rowToArticle(row)], type))[0];
}

/** Admin: one entry by id (any status). */
export async function getEntryById(id: string): Promise<ContentArticle | null> {
  const row = await db.contentEntry.findUnique({ where: { id } });
  return row ? rowToArticle(row) : null;
}

// Convenience getters matching today's public pages.
export const getPublishedPosts = cache(async () => [...(await listEntries("POST"))].sort(byDateDesc));
export const getPublishedGuides = cache(async () => listEntries("GUIDE"));
export const getHelpArticles = cache(async () => listEntries("HELP"));
export const getLegalPages = cache(async () => listEntries("LEGAL"));
export const getPublishedPages = cache(async () => listEntries("PAGE"));
export const getPost = (slug: string, opts?: { preview?: boolean }) => getEntry("POST", slug, opts);
export const getGuide = (slug: string, opts?: { preview?: boolean }) => getEntry("GUIDE", slug, opts);
export const getHelpArticle = (slug: string, opts?: { preview?: boolean }) => getEntry("HELP", slug, opts);
export const getLegalPage = (slug: string, opts?: { preview?: boolean }) => getEntry("LEGAL", slug, opts);
export const getPage = (slug: string, opts?: { preview?: boolean }) => getEntry("PAGE", slug, opts);

/** Whether a type is served from the DB (true) or from the TS fallback (false). */
export async function contentSource(type: ContentType): Promise<"db" | "code"> {
  return (await typeInDb(type)) ? "db" : "code";
}

export type ImportResult = { created: number; updated: number; skipped: number };

/**
 * Copies all TS content (POSTS, GUIDES, HELP, LEGAL) into ContentEntry as PUBLISHED, with blocks converted
 * from sections and meta (cover, hue, readMins, date, updated, featured, collection, categories).
 * Existing entries (same type + slug) are left alone unless `force`. Callers must check the owner role.
 */
export async function importDefaultContent(user: AuditActor, opts: { force?: boolean } = {}): Promise<ImportResult> {
  const result: ImportResult = { created: 0, updated: 0, skipped: 0 };
  for (const type of CONTENT_TYPES) {
    for (const a of codeContent(type)) {
      const data = articleToRowData(a);
      const existing = await db.contentEntry.findUnique({ where: { type_slug: { type, slug: a.slug } }, select: { id: true } });
      if (existing && !opts.force) {
        result.skipped++;
        continue;
      }
      if (existing) {
        await db.contentEntry.update({ where: { id: existing.id }, data: { ...data, updatedById: user?.id ?? null } });
        result.updated++;
      } else {
        await db.contentEntry.create({ data: { ...data, updatedById: user?.id ?? null } });
        result.created++;
      }
    }
  }
  await logAudit(user, "content.import", opts.force ? "all (overwrite)" : "all", `${result.created} created, ${result.updated} updated, ${result.skipped} skipped`);
  revalidatePath("/", "layout");
  return result;
}

/** Revalidates the public page of an entry plus its listing (call after saving/publishing). */
export function revalidateEntry(type: ContentType, slug: string) {
  revalidatePath(entryPath(type, slug));
  revalidatePath(entryPath(type, "").replace(/\/$/, "") || "/");
  revalidatePath("/sitemap.xml");
}
