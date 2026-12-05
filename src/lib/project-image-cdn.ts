import "server-only";
/** Bundled images always stay on our domain; obsolete CDN settings cannot restore old catalog copies. */
export function projectImageUrl(src: string): string {
  return src;
}
