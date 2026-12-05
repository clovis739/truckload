/**
 * Recognises uploaded-file URLs wherever they're stored. Pure module (safe in client components).
 *
 * Local development (no Blob token) stores files on disk and serves them at
 *   /media/lots/<file>   lot photos
 *   /media/lib/<file>    media library
 * On Vercel, files live in Vercel Blob under the same folders:
 *   https://<store>.public.blob.vercel-storage.com/lots/<file>
 *   https://<store>.public.blob.vercel-storage.com/media/<file>
 */

const BLOB_HOST = /^https:\/\/[a-z0-9-]+\.public\.blob\.vercel-storage\.com\//i;

export function isBlobUrl(url: string) {
  return BLOB_HOST.test(url);
}

const CLOUDINARY = /^https:\/\/res\.cloudinary\.com\/[^/]+\/image\/upload\//i;

/** A Cloudinary image (uploaded by the admin when Cloudinary is the photo storage). */
export function isCloudinaryUrl(url: string) {
  return CLOUDINARY.test(url);
}

/** Folder segment of an uploaded Cloudinary file: ".../<folder>/lots/<file>" → "lots". */
function cloudinaryKind(url: string) {
  return new URL(url).pathname.match(/\/(lots|media)\/[^/]+$/)?.[1];
}

/**
 * Display URL for an image. Site images (/images/…) use our pre-made WebP copies; Cloudinary images are resized
 * and served in the best format for the browser — `width` is the largest size the page shows. Other URLs are
 * returned unchanged.
 * Feeds and structured data should keep the original URL.
 */
export function displayImage(url: string, width?: number) {
  if (url && isOptimizable(url)) return optimizedPath(url, pickWidth(width));
  if (!url || !isCloudinaryUrl(url)) return url;
  // Replace our generated sizing layer rather than stacking it on each render.
  const base = url.replace(/\/image\/upload\/((?:f_auto|q_auto|c_limit|w_\d+)(?:,(?:f_auto|q_auto|c_limit|w_\d+))*)\//, "/image/upload/");
  const size = width && Number.isFinite(width) ? Math.round(Math.max(32, Math.min(width, 2000))) : undefined;
  const t = ["f_auto", "q_auto", ...(size ? ["c_limit", `w_${size}`] : [])].join(",");
  return base.replace(/\/image\/upload\//, `/image/upload/${t}/`);
}

/** Browser chooses a bounded variant (our WebP copies or the CDN); Blob and third-party URLs are untouched. */
export function imageSrcSet(url: string, maxWidth = 1600): string | undefined {
  if (url && isOptimizable(url)) {
    const top = pickWidth(maxWidth);
    return OPT_WIDTHS.filter((w) => w <= top).map((w) => `${optimizedPath(url, w)} ${w}w`).join(", ");
  }
  if (!isCloudinaryUrl(url)) return undefined;
  const limit = Number.isFinite(maxWidth) ? Math.round(Math.max(32, Math.min(maxWidth, 2000))) : 1600;
  const widths = [...new Set([160, 320, 480, 640, 960, 1280, 1600, 2000].filter(w => w < limit).concat(limit))];
  return widths.map(w => `${displayImage(url, w)} ${w}w`).join(", ");
}

/**
 * Site images in /public/images have small WebP copies made by scripts/optimize-images.mjs (run before every
 * build): /images/products/a.jpg → /images/_opt/960/products/a.webp. Keep OPT_WIDTHS in step with that script.
 */
export const OPT_WIDTHS = [240, 480, 960, 1600] as const;
const ORIGINAL = /^\/images\/(?!_opt\/)(.+)\.(?:jpe?g|png|webp)$/i;
const COPY = /^\/images\/_opt\/\d+\/(.+)\.webp$/i;

/** "products/a" for /images/products/a.jpg or any of its copies (/images/_opt/960/products/a.webp), else null. */
function optKey(url: string) {
  return url.match(COPY)?.[1] ?? url.match(ORIGINAL)?.[1] ?? null;
}

function isOptimizable(url: string) {
  return optKey(url) !== null;
}

/** Smallest copy at least `width` px wide (the largest copy for bigger slots). */
function pickWidth(width?: number) {
  const w = width && Number.isFinite(width) ? width : 960;
  return OPT_WIDTHS.find((x) => x >= w) ?? OPT_WIDTHS[OPT_WIDTHS.length - 1];
}

function optimizedPath(url: string, width: number) {
  return `/images/_opt/${width}/${optKey(url)}.webp`;
}

/** A lot photo we uploaded (disk, Vercel Blob or Cloudinary). */
export function isLotPhotoUrl(url: string) {
  return url.startsWith("/media/lots/") || (isBlobUrl(url) && new URL(url).pathname.startsWith("/lots/")) || (isCloudinaryUrl(url) && cloudinaryKind(url) === "lots");
}

/** A media library file we uploaded (disk, Vercel Blob or Cloudinary). */
export function isMediaLibUrl(url: string) {
  return url.startsWith("/media/lib/") || (isBlobUrl(url) && new URL(url).pathname.startsWith("/media/")) || (isCloudinaryUrl(url) && cloudinaryKind(url) === "media");
}
