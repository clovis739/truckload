"use client";

import { useBrand } from "./BrandProvider";

/**
 * Brand mark: a rounded badge with two stacked chevrons (rising, "prime") over a pallet base.
 * `tone="light"`: navy badge for light backgrounds; `tone="dark"`: white badge for navy/dark backgrounds.
 * The same drawing is inlined in src/app/icon.svg, src/app/logo.png/route.tsx and src/app/opengraph-image.tsx.
 */
export function BrandMark({ tone = "light", className = "h-9 w-9" }: { tone?: "light" | "dark"; className?: string }) {
  const badge = tone === "dark" ? "#ffffff" : "#00205f";
  const ink = tone === "dark" ? "#00205f" : "#ffffff";
  const accent = tone === "dark" ? "#0b45c4" : "#8fb3ff";
  return (
    <svg viewBox="0 0 32 32" className={`shrink-0 ${className}`} aria-hidden>
      <rect x="1" y="1" width="30" height="30" rx="8" fill={badge} />
      <path d="M9 14.5 16 8.5l7 6" fill="none" stroke={accent} strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" />
      <path d="M9 20.2 16 14.2l7 6" fill="none" stroke={ink} strokeWidth="2.8" strokeLinecap="round" strokeLinejoin="round" />
      <rect x="8.6" y="22.8" width="14.8" height="2.8" rx="1.4" fill={ink} />
    </svg>
  );
}

/** A trailing descriptor ("Liquidation") is set as a small tracked second line under the main name. */
const DESCRIPTOR = /\s+(liquidation|liquidators|wholesale)$/i;

/**
 * Header/footer logo: the brand mark + the business name (Admin → Site settings → Business profile).
 * "Prime Source Liquidation" renders as a two-line lockup: PRIME SOURCE over a tracked LIQUIDATION.
 * The optional "accent" part of the name is shown in the brand blue. Pass name/accent to preview unsaved values.
 */
export function Logo({ className = "", name, accent, tone = "light" }: { className?: string; name?: string; accent?: string; tone?: "light" | "dark" }) {
  const brand = useBrand();
  const full = (name ?? brand.name).trim() || "Prime Source Liquidation";
  const m = full.match(DESCRIPTOR);
  const text = m ? full.slice(0, m.index) : full;
  const sub = m ? m[1] : "";
  const acc = (accent ?? brand.accent).trim();
  const i = acc ? text.lastIndexOf(acc) : -1;
  const accentClass = tone === "dark" ? "text-[#8fb3ff]" : "text-signal";
  return (
    <span className={`inline-flex min-w-0 items-center gap-2.5 ${className}`} aria-label={full}>
      <BrandMark tone={tone} className="h-9 w-9" />
      <span className="flex min-w-0 flex-col" aria-hidden>
        <span className="truncate font-display text-[17px] font-extrabold leading-none tracking-[-0.03em] sm:text-lg">
          {i >= 0 ? (
            <>
              {text.slice(0, i)}
              <span className={accentClass}>{acc}</span>
              {text.slice(i + acc.length)}
            </>
          ) : (
            text
          )}
        </span>
        {sub && (
          <span className="mt-1 flex items-center gap-1.5 text-[9px] font-semibold uppercase leading-none tracking-[0.32em] opacity-70">
            {sub}
            <span className="h-px w-4 bg-current opacity-60" />
          </span>
        )}
      </span>
    </span>
  );
}
