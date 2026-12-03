import type { ReactNode } from "react";
import { HeroBackground } from "@/components/content/HeroBackground";

type Size = "sm" | "md" | "lg";

const PAD: Record<Size, string> = {
  sm: "py-10 sm:py-14",
  md: "py-14 sm:py-20",
  lg: "py-16 sm:py-24 lg:py-28",
};
const H1: Record<Size, string> = {
  sm: "text-3xl sm:text-4xl lg:text-[44px]",
  md: "text-4xl sm:text-5xl",
  lg: "text-4xl sm:text-5xl lg:text-[60px]",
};

/**
 * Reusable page hero: a full-bleed background photo under a navy wash, with white copy on top.
 *
 * - `bg`: an image ref — a stock photo key from src/content/photos.ts ("warehouseWide"), a media-library URL or an https URL.
 * - `eyebrow`, `title`, `subtitle`: the heading block (title renders as the page's h1).
 * - `children`: extra content under the subtitle (buttons, a search box, filter chips…).
 * - `aside`: an optional right-hand column (a form, a card); the hero becomes two columns from `md`.
 * - `breadcrumb`: optional small line above the eyebrow.
 * - `align`: "left" (default) or "center" (ignored when there is an aside).
 * - `size`: vertical padding and heading size — "sm" for listing pages, "md" default, "lg" for landing pages.
 */
export function PageHero({
  bg,
  eyebrow,
  title,
  subtitle,
  children,
  aside,
  breadcrumb,
  align = "left",
  size = "md",
  className = "",
}: {
  bg: string;
  eyebrow?: ReactNode;
  title: ReactNode;
  subtitle?: ReactNode;
  children?: ReactNode;
  aside?: ReactNode;
  breadcrumb?: ReactNode;
  align?: "left" | "center";
  size?: Size;
  className?: string;
}) {
  const center = align === "center" && !aside;
  return (
    <section className={`relative isolate overflow-hidden bg-navy text-white ${className}`}>
      <HeroBackground refStr={bg} />
      {/* Navy wash: stronger behind the copy so white text always reads, lighter where the photo shows through. */}
      <div
        aria-hidden
        className={`absolute inset-0 ${center ? "bg-navy/75" : "bg-linear-to-r from-navy/95 via-navy/80 to-navy/45"}`}
      />
      <div aria-hidden className="pointer-events-none absolute inset-0 bg-[radial-gradient(55%_80%_at_100%_0%,rgba(63,114,229,0.35),transparent_70%)]" />
      <div
        className={`container-pp relative ${PAD[size]} ${
          aside ? "grid grid-cols-1 items-center gap-8 md:grid-cols-[minmax(0,1.2fr)_minmax(0,1fr)] md:gap-10" : ""
        }`}
      >
        <div className={`min-w-0 ${center ? "mx-auto max-w-3xl text-center" : "max-w-3xl"}`}>
          {breadcrumb && <nav className="mb-4 break-words text-xs text-white/65 [&_a:hover]:text-white [&_a:hover]:underline">{breadcrumb}</nav>}
          {eyebrow && (
            <p className="inline-flex rounded-full bg-white/12 px-3 py-1 text-[11px] font-medium uppercase tracking-[0.08em] text-[#cfe0ff] backdrop-blur-sm">
              {eyebrow}
            </p>
          )}
          <h1 className={`${eyebrow ? "mt-4" : ""} text-balance break-words font-extrabold leading-[1.08] tracking-[-0.03em] ${H1[size]}`}>{title}</h1>
          {subtitle && <div className={`mt-4 max-w-2xl text-pretty font-light text-white/80 sm:text-[17px] ${center ? "mx-auto" : ""}`}>{subtitle}</div>}
          {children && <div className="mt-7">{children}</div>}
        </div>
        {aside && <div className="min-w-0">{aside}</div>}
      </div>
    </section>
  );
}
