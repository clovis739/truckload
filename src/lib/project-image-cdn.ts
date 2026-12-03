import "server-only";
import images from "@/content/project-image-cdn.json";

const uploaded: Record<string, string> = images;
/** Serve project files on our domain by default. CDN delivery is an explicit deployment option. */
export function projectImageUrl(src: string): string {
  if (process.env.NEXT_PUBLIC_IMAGE_DELIVERY !== "cdn") return src;
  return Object.hasOwn(uploaded, src) ? uploaded[src] : src;
}
