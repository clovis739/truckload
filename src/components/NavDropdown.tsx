"use client";

import Link from "next/link";
import { useCallback, useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useI18n } from "@/i18n/client";
import { usePathname } from "next/navigation";
import { ArrowRight, Boxes, ChevronDown, ChevronRight, Cpu, Gamepad2, LayoutGrid, Shirt, ShoppingBasket, Sofa, Wrench, type LucideIcon } from "lucide-react";

type L = { label: string; href: string };

export const isExternalHref = (href: string) => /^(https?:|mailto:|tel:)/i.test(href);

/** Link that uses next/link for internal paths and a plain <a> (new tab for http) for external ones. */
export function SmartLink({ href: rawHref, className, children, onClick }: { href: string; className?: string; children: React.ReactNode; onClick?: () => void }) {
  // Internal links keep the visitor's language (/es/… on Spanish pages).
  const { lh } = useI18n();
  const href = lh(rawHref);
  if (href.split(/[?#]/)[0] === "/credits") return null;
  if (isExternalHref(href)) {
    const http = /^https?:/i.test(href);
    return (
      <a href={href} className={className} onClick={onClick} {...(http ? { target: "_blank", rel: "noopener noreferrer" } : {})}>
        {children}
      </a>
    );
  }
  return (
    <Link href={href} className={className} onClick={onClick}>
      {children}
    </Link>
  );
}

/**
 * Header quick link with a dropdown of child links. The header strip scrolls horizontally, so the panel is
 * portalled and positioned under the button (fixed) instead of being clipped by the strip.
 */
export type MegaLink = L & { subs?: L[] };
/** `key` is the untranslated department name (picks its icon); `label` is what's shown. */
export type LinkGroup = { key?: string; label: string; links: MegaLink[] };

export function NavDropdown({
  item,
  childLinks,
  className,
  allLabel,
  showAll = true,
  groups,
  extraLinks = [],
}: {
  item: L;
  childLinks: L[];
  className: string;
  /** Text for the first ("see everything") link; defaults to "All <label>". */
  allLabel?: string;
  /** Set false to list only the child links. */
  showAll?: boolean;
  /** Mega-menu mode: links in titled columns (e.g. categories by department). `childLinks` is ignored. */
  groups?: LinkGroup[];
  /** Mega-menu mode: quick links in the side panel (e.g. all lots and lot sizes). */
  extraLinks?: L[];
}) {
  const { t } = useI18n();
  const mega = !!groups?.length;
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState<{ left: number; top: number; width: number } | null>(null);
  const btn = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const id = useId();
  const pathname = usePathname();
  // Hover (mouse / pen): open right away on enter, close shortly after leaving both the button and the panel
  // (the short delay lets the pointer cross the gap between them). Touch and keyboard keep click / Enter.
  const closeTimer = useRef<number | null>(null);
  const hoverOpened = useRef(false);
  const cancelClose = () => {
    if (closeTimer.current) window.clearTimeout(closeTimer.current);
    closeTimer.current = null;
  };
  const hoverOpen = (e: React.PointerEvent) => {
    if (e.pointerType === "touch") return;
    cancelClose();
    if (!open) {
      hoverOpened.current = true;
      place();
      setOpen(true);
    }
  };
  const hoverClose = (e: React.PointerEvent) => {
    if (e.pointerType === "touch") return;
    cancelClose();
    closeTimer.current = window.setTimeout(() => {
      setOpen(false);
      hoverOpened.current = false;
    }, 180);
  };
  useEffect(() => cancelClose, []);

  const place = useCallback(() => {
    const r = btn.current?.getBoundingClientRect();
    if (!r) return;
    const vw = document.documentElement.clientWidth;
    const w = Math.min(mega ? 1100 : 256, vw - 16);
    // The mega menu is centred under the button (clamped to the viewport); the small list aligns to its left edge.
    const left = mega ? r.left + r.width / 2 - w / 2 : r.left;
    // Width comes from JS (clientWidth excludes the scrollbar, unlike 100vw), so the panel never slides under it.
    setPos({ left: Math.max(8, Math.min(left, vw - w - 8)), top: r.bottom + 6, width: w });
  }, [mega]);

  useEffect(() => setOpen(false), [pathname]);
  useEffect(() => {
    if (!open) hoverOpened.current = false;
  }, [open]);

  useLayoutEffect(() => {
    if (!open) return;
    place();
    const onMove = (e: Event) => {
      if (e.target instanceof Node && panel.current?.contains(e.target)) return;
      place();
    };
    const onDown = (e: PointerEvent) => {
      const t = e.target as Node;
      if (!btn.current?.contains(t) && !panel.current?.contains(t)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setOpen(false);
        btn.current?.focus();
      }
    };
    window.addEventListener("scroll", onMove, true);
    window.addEventListener("resize", onMove);
    document.addEventListener("pointerdown", onDown, true);
    document.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("scroll", onMove, true);
      window.removeEventListener("resize", onMove);
      document.removeEventListener("pointerdown", onDown, true);
      document.removeEventListener("keydown", onKey);
    };
  }, [open, place]);

  const focusItem = (dir: 1 | -1 | "first") => {
    const links = Array.from(panel.current?.querySelectorAll<HTMLElement>("a, [data-rail]") ?? []);
    if (!links.length) return;
    const i = links.indexOf(document.activeElement as HTMLElement);
    const next = dir === "first" ? 0 : (i + dir + links.length) % links.length;
    links[next]?.focus();
  };

  const links: L[] = showAll ? [item, ...childLinks] : childLinks;
  return (
    <>
      <button
        ref={btn}
        type="button"
        className={`${className} inline-flex items-center gap-1 ${open && !/\bbg-ink\b/.test(className) ? "bg-sand text-signal-dark" : ""}`}
        aria-expanded={open}
        aria-controls={open ? id : undefined}
        data-open={open || undefined}
        onPointerEnter={hoverOpen}
        onPointerLeave={hoverClose}
        onClick={() => {
          // A click right after hover-opening keeps the menu open instead of toggling it shut.
          if (hoverOpened.current) {
            hoverOpened.current = false;
            setOpen(true);
            return;
          }
          setOpen((o) => !o);
        }}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown") {
            e.preventDefault();
            setOpen(true);
            requestAnimationFrame(() => focusItem("first"));
          }
        }}
      >
        {item.label}
        <ChevronDown aria-hidden className={`h-3.5 w-3.5 transition-transform motion-reduce:transition-none ${open ? "rotate-180" : ""}`} />
      </button>
      {open &&
        pos &&
        createPortal(
          <div
            ref={panel}
            id={id}
            className={`pp-pop pp-pop-in fixed z-[55] overflow-y-auto overscroll-contain bg-white text-sm ${mega ? "pp-mega max-h-[min(82vh,38rem)] rounded-2xl p-0" : "max-h-[min(70vh,28rem)] rounded-xl p-1.5"}`}
            data-lenis-prevent=""
            style={{ left: pos.left, top: pos.top, width: pos.width }}
            onPointerEnter={(e) => e.pointerType !== "touch" && cancelClose()}
            onPointerLeave={hoverClose}
            onKeyDown={(e) => {
              if (e.key === "ArrowDown" || e.key === "ArrowUp") {
                e.preventDefault();
                focusItem(e.key === "ArrowDown" ? 1 : -1);
              } else if (e.key === "Tab") setOpen(false);
            }}
          >
            {mega ? (
              <MegaPanel groups={groups!} allHref={item.href} allLabel={allLabel ?? `All ${item.label.toLowerCase()}`} extraLinks={extraLinks} close={() => setOpen(false)} />
            ) : (
            <ul>
              {links.map((l, i) => (
                <li key={`${l.href}-${i}`}>
                  <SmartLink href={l.href} onClick={() => setOpen(false)} className={`block rounded-lg px-3 py-2 hover:bg-sand focus-visible:bg-sand focus-visible:outline-none ${showAll && i === 0 ? "font-semibold" : ""}`}>
                    {showAll && i === 0 ? allLabel ?? `All ${l.label.toLowerCase()}` : l.label}
                  </SmartLink>
                </li>
              ))}
            </ul>
            )}
          </div>,
          document.body,
        )}
    </>
  );
}

const GROUP_ICONS: Record<string, LucideIcon> = {
  "Electronics & Tech": Cpu,
  "Home & Living": Sofa,
  "Fashion & Beauty": Shirt,
  "Everyday & Bulk": ShoppingBasket,
  "Hobbies & Family": Gamepad2,
  "Tools, Auto & Industrial": Wrench,
};

/**
 * Categories mega menu: a department rail on the left (hover, focus or click switches department), the
 * department's categories as photo cards in the middle, and a brand panel with "browse all" and lot-size links.
 */
function MegaPanel({ groups, allHref, allLabel, extraLinks, close }: { groups: LinkGroup[]; allHref: string; allLabel: string; extraLinks: L[]; close: () => void }) {
  const { t } = useI18n();
  const [active, setActive] = useState(0);
  const g = groups[Math.min(active, groups.length - 1)];
  const GIcon = (g.key && GROUP_ICONS[g.key]) || Boxes;
  return (
    <div className="grid min-h-[22rem] grid-cols-[14.5rem_minmax(0,1fr)_14rem]">
      {/* Departments */}
      <div className="border-r border-line/70 bg-sand/70 p-2" role="tablist" aria-orientation="vertical" aria-label={t("Departments")}>
        <p className="px-3 pb-2 pt-2 text-[11px] font-semibold uppercase tracking-wider text-muted">{t("Departments")}</p>
        {groups.map((x, i) => {
          const Icon = (x.key && GROUP_ICONS[x.key]) || Boxes;
          const on = i === active;
          return (
            <button
              key={x.label}
              type="button"
              role="tab"
              data-rail=""
              aria-selected={on}
              onPointerEnter={(e) => e.pointerType !== "touch" && setActive(i)}
              onFocus={() => setActive(i)}
              onClick={() => setActive(i)}
              className={`group relative flex w-full items-center gap-2.5 rounded-xl px-3 py-2.5 text-left transition-colors focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-signal ${
                on ? "bg-white font-semibold text-ink shadow-[0_6px_18px_-12px_rgba(13,37,61,0.5)]" : "text-ink/75 hover:bg-white/70 hover:text-ink"
              }`}
            >
              <span className={`grid h-8 w-8 shrink-0 place-items-center rounded-lg transition-colors ${on ? "bg-signal text-white" : "bg-white text-signal"}`}>
                <Icon aria-hidden className="h-4 w-4" />
              </span>
              <span className="min-w-0 flex-1 whitespace-normal leading-tight">{x.label}</span>
              <ChevronRight aria-hidden className={`h-3.5 w-3.5 shrink-0 transition ${on ? "translate-x-0 text-signal" : "-translate-x-1 opacity-0"}`} />
            </button>
          );
        })}
      </div>

      {/* Categories in the active department, each with its sub-category titles */}
      <div className="min-w-0 p-5" role="tabpanel" aria-label={g.label}>
        <p className="mb-4 flex items-center gap-2.5 font-display text-lg font-bold leading-tight text-ink">
          <span className="grid h-9 w-9 place-items-center rounded-xl bg-signal/10 text-signal">
            <GIcon aria-hidden className="h-[18px] w-[18px]" />
          </span>
          {g.label}
        </p>
        <div className="grid grid-cols-2 gap-x-6 gap-y-5 xl:grid-cols-3">
          {g.links.map((l) => (
            <div key={l.href} className="min-w-0">
              <SmartLink href={l.href} onClick={close} className="mb-1 inline-block rounded-md px-2 py-1 font-semibold text-ink hover:text-signal-dark focus-visible:bg-signal/5 focus-visible:outline-none">
                {l.label}
              </SmartLink>
              {!!l.subs?.length && (
                <ul className="border-l border-line/80 pl-1">
                  {l.subs.map((sc) => (
                    <li key={sc.href}>
                      <SmartLink href={sc.href} onClick={close} className="block rounded-md px-2 py-1 text-[13px] text-ink/70 hover:bg-signal/5 hover:text-signal-dark focus-visible:bg-signal/5 focus-visible:outline-none">
                        {sc.label}
                      </SmartLink>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          ))}
        </div>
      </div>

      {/* Browse everything */}
      <div className="flex flex-col gap-3 border-l border-line/70 p-3">
        <SmartLink
          href={allHref}
          onClick={close}
          className="group/all relative flex flex-1 flex-col justify-end overflow-hidden rounded-xl bg-linear-to-br from-navy via-ink to-signal p-4 text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-signal"
        >
          <span aria-hidden className="absolute -right-8 -top-8 h-32 w-32 rounded-full bg-white/10 transition-transform duration-500 group-hover/all:scale-125" />
          <span aria-hidden className="absolute -right-2 top-10 h-16 w-16 rounded-full bg-white/10" />
          <LayoutGrid aria-hidden className="relative mb-auto h-6 w-6 text-white/90" />
          <span className="relative mt-8 block font-display text-base font-bold leading-snug">{t("Every lot, organised by what's inside.")}</span>
          <span className="relative mt-3 inline-flex items-center gap-1.5 text-sm font-semibold">
            {allLabel} <ArrowRight aria-hidden className="h-4 w-4 transition-transform group-hover/all:translate-x-1" />
          </span>
        </SmartLink>
        {extraLinks.length > 0 && (
          <div>
            <p className="px-2 pb-1 text-[11px] font-semibold uppercase tracking-wider text-muted">{t("Shop by size")}</p>
            <ul>
              {extraLinks.map((l) => (
                <li key={l.href}>
                  <SmartLink href={l.href} onClick={close} className="flex items-center justify-between gap-2 rounded-lg px-2 py-1.5 font-medium hover:bg-signal/5 hover:text-signal-dark focus-visible:bg-signal/5 focus-visible:outline-none">
                    <span className="min-w-0 truncate">{l.label}</span>
                    <ChevronRight aria-hidden className="h-3.5 w-3.5 shrink-0 text-muted" />
                  </SmartLink>
                </li>
              ))}
            </ul>
          </div>
        )}
      </div>
    </div>
  );
}
