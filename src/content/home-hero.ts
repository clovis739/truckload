/** Compagnons / Unsplash. Original source and license recorded in PHOTO-CREDITS.md. */
export const HOME_WAREHOUSE_PHOTO = "/images/marketing/warehouse-aisle.webp";

/** Upgrade the previous default, while preserving images chosen through the admin editor. */
export function homeHeroPhoto(ref: string) {
  return /^https:\/\/images\.unsplash\.com\/photo-1553413077-190dd305871c(?:\?|$)/.test(ref)
    ? HOME_WAREHOUSE_PHOTO
    : ref;
}
