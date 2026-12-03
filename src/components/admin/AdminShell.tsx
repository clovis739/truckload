"use client";

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useId, useRef, useState, useTransition, type ReactNode } from "react";
import {
  Boxes,
  ChevronDown,
  ChevronsLeft,
  ChevronsRight,
  ExternalLink,
  FileText,
  FolderTree,
  Loader2,
  LogOut,
  Menu,
  Plus,
  Search,
  ShoppingBag,
  TicketPercent,
  User,
  UserCog,
  Users,
  X,
  type LucideIcon,
} from "lucide-react";
import { logout } from "@/app/actions/auth";
import { adminSearch, type AdminSearchHit, type AdminSearchResult } from "@/app/actions/adminSearch";
import { ROLE_INFO, asRole, type Perm } from "@/lib/permissions";
import { NAV_COOKIE, activeChild, currentNavLabel, navAllowed, sectionActive, visibleNav, type AdminNavSection, type NavBadges } from "./nav";
import { Badge, StatusPill } from "./Badge";

type ShellUser = { name: string; email: string; role: string };

/**
 * Admin chrome, laid out like WooCommerce: a fixed ink sidebar of sections with sub-pages (icons only when
 * collapsed, a drawer on phones) and a top bar with a search across orders, products and customers, an
 * "Add new" menu, "View site" and the user menu. Pages render their own <PageHeader> inside `children`.
 */
export function AdminShell({
  user,
  perms,
  storeName,
  badges,
  initialCollapsed,
  children,
}: {
  user: ShellUser;
  perms: Perm[];
  storeName: string;
  badges: NavBadges;
  initialCollapsed: boolean;
  children: ReactNode;
}) {
  const path = usePathname();
  const search = useSearchParams();
  const [collapsed, setCollapsed] = useState(initialCollapsed);
  const [drawer, setDrawer] = useState(false);
  const [phoneSearch, setPhoneSearch] = useState(false);
  const sections = visibleNav(user.role, perms);

  useEffect(() => {
    setDrawer(false);
    setPhoneSearch(false);
  }, [path, search]);
  useEffect(() => {
    if (!drawer) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setDrawer(false);
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener("keydown", onKey);
    };
  }, [drawer]);

  const toggleCollapsed = () => {
    const next = !collapsed;
    setCollapsed(next);
    document.cookie = `${NAV_COOKIE}=${next ? "collapsed" : "open"}; path=/dashboard; max-age=31536000; samesite=lax`;
  };

  const canSearch = perms.includes("orders") || perms.includes("lots") || perms.includes("customers");

  return (
    <div className="min-h-dvh bg-[#f5f1e8]">
      <a href="#admin-main" className="sr-only z-[80] rounded-lg bg-white px-4 py-2 font-semibold focus:not-sr-only focus:fixed focus:left-3 focus:top-3">
        Skip to content
      </a>

      {/* Desktop sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-40 hidden flex-col bg-ink text-white transition-[width] duration-200 lg:flex ${collapsed ? "w-[72px]" : "w-64"}`}
        aria-label="Admin"
      >
        <SidebarBody sections={sections} storeName={storeName} badges={badges} collapsed={collapsed} path={path} search={search} />
        <button
          type="button"
          onClick={toggleCollapsed}
          className="flex h-11 shrink-0 items-center gap-2 border-t border-white/10 px-5 text-xs font-semibold text-white/60 hover:bg-white/5 hover:text-white focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-signal"
          aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
          aria-expanded={!collapsed}
        >
          {collapsed ? <ChevronsRight aria-hidden className="h-4 w-4" /> : <><ChevronsLeft aria-hidden className="h-4 w-4" /> Collapse menu</>}
        </button>
      </aside>

      {/* Phone / tablet drawer */}
      {drawer && (
        <div className="fixed inset-0 z-[60] lg:hidden" role="dialog" aria-modal="true" aria-label="Admin menu" data-lenis-prevent>
          <button type="button" aria-label="Close menu" className="absolute inset-0 h-full w-full bg-ink/60" onClick={() => setDrawer(false)} />
          <aside className="absolute inset-y-0 left-0 flex w-[min(18rem,86vw)] flex-col bg-ink pb-[env(safe-area-inset-bottom)] pt-[env(safe-area-inset-top)] text-white">
            <button
              type="button"
              onClick={() => setDrawer(false)}
              className="absolute right-2 top-3 grid h-10 w-10 place-items-center rounded-full text-white/70 hover:bg-white/10 hover:text-white"
              aria-label="Close menu"
            >
              <X aria-hidden className="h-5 w-5" />
            </button>
            <SidebarBody sections={sections} storeName={storeName} badges={badges} collapsed={false} path={path} search={search} />
          </aside>
        </div>
      )}

      <div className={`flex min-h-dvh min-w-0 flex-col bg-sand transition-[padding] duration-200 ${collapsed ? "lg:pl-[72px]" : "lg:pl-64"}`}>
        {/* Top bar */}
        <header className="sticky top-0 z-30 border-b border-[#e6e0d2] bg-white">
          <div className="flex h-14 items-center gap-2 px-3 sm:gap-3 sm:px-6">
            <button
              type="button"
              onClick={() => setDrawer(true)}
              className="grid h-10 w-10 shrink-0 place-items-center rounded-lg hover:bg-sand lg:hidden"
              aria-label="Open admin menu"
              aria-expanded={drawer}
            >
              <Menu aria-hidden className="h-5 w-5" />
            </button>
            <p className="min-w-0 truncate font-display text-base font-bold md:hidden">{currentNavLabel(path)}</p>
            {canSearch && (
              <div className="hidden min-w-0 max-w-xl flex-1 md:block">
                <GlobalSearch perms={perms} />
              </div>
            )}
            <div className="ml-auto flex shrink-0 items-center gap-1 sm:gap-2">
              {canSearch && (
                <button
                  type="button"
                  onClick={() => setPhoneSearch(true)}
                  className="grid h-10 w-10 place-items-center rounded-lg hover:bg-sand md:hidden"
                  aria-label="Search orders, products and customers"
                >
                  <Search aria-hidden className="h-5 w-5" />
                </button>
              )}
              <AddNewMenu role={user.role} perms={perms} />
              <Link
                href="/"
                className="hidden items-center gap-1.5 rounded-lg px-3 py-2 text-sm font-semibold hover:bg-sand focus-visible:outline-2 focus-visible:outline-signal xl:inline-flex"
                target="_blank"
              >
                View site <ExternalLink aria-hidden className="h-3.5 w-3.5" />
              </Link>
              <UserMenu user={user} />
            </div>
          </div>
          {phoneSearch && (
            <div className="border-t border-[#e6e0d2] px-3 py-2 md:hidden">
              <div className="flex items-center gap-2">
                <div className="min-w-0 flex-1">
                  <GlobalSearch perms={perms} autoFocus onDone={() => setPhoneSearch(false)} />
                </div>
                <button type="button" onClick={() => setPhoneSearch(false)} className="shrink-0 rounded-lg px-2 py-2 text-sm font-semibold text-muted hover:bg-sand">
                  Cancel
                </button>
              </div>
            </div>
          )}
        </header>

        {/* The root layout already wraps pages in <main>, so this is a plain region. */}
        <div id="admin-main" tabIndex={-1} className="min-w-0 flex-1 px-4 py-6 outline-none sm:px-6 sm:py-8 lg:px-8">
          <div className="mx-auto w-full max-w-7xl">{children}</div>
        </div>
      </div>
    </div>
  );
}

function Count({ n, dot }: { n: number; dot?: boolean }) {
  if (n <= 0) return null;
  if (dot) return <span aria-hidden className="absolute right-2 top-2 h-2 w-2 rounded-full bg-signal" />;
  return (
    <span className="rounded-full bg-signal px-2 py-0.5 text-[11px] font-bold leading-none text-white">
      {n > 99 ? "99+" : n}
      <span className="sr-only"> waiting</span>
    </span>
  );
}

function SidebarBody({
  sections,
  storeName,
  badges,
  collapsed,
  path,
  search,
}: {
  sections: AdminNavSection[];
  storeName: string;
  badges: NavBadges;
  collapsed: boolean;
  path: string;
  search: URLSearchParams;
}) {
  // The first matching section is the current one (Dashboard wins for the inbox, which Customers also links to).
  const current = sections.findIndex((s) => sectionActive(s, path));
  const [open, setOpen] = useState<Set<number>>(() => new Set(current >= 0 ? [current] : []));
  useEffect(() => {
    if (current >= 0) setOpen((o) => (o.has(current) ? o : new Set(o).add(current)));
  }, [current]);
  const toggle = (i: number) =>
    setOpen((o) => {
      const n = new Set(o);
      if (n.has(i)) n.delete(i);
      else n.add(i);
      return n;
    });

  return (
    <>
      <Link
        href="/dashboard"
        className={`flex h-16 shrink-0 items-center gap-3 border-b border-white/10 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-signal ${collapsed ? "justify-center px-2" : "px-5"}`}
        title={collapsed ? storeName : undefined}
      >
        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-lg bg-signal font-display text-sm font-bold">{storeName.slice(0, 2).toUpperCase()}</span>
        {!collapsed && (
          <span className="min-w-0 pr-8 lg:pr-0">
            <span className="block truncate text-sm font-semibold">{storeName}</span>
            <span className="text-[11px] uppercase tracking-wider text-white/50">Store admin</span>
          </span>
        )}
      </Link>
      <nav className="min-h-0 flex-1 overflow-y-auto overscroll-contain py-3 [scrollbar-width:thin]" aria-label="Admin sections" data-lenis-prevent>
        <ul className={collapsed ? "space-y-1 px-2" : "space-y-0.5 px-2"}>
          {sections.map((s, i) => {
            const active = i === current;
            const expanded = !collapsed && open.has(i);
            const count = s.badge ? badges[s.badge] ?? 0 : 0;
            const sub = activeChild(s, path, search);
            const Icon = s.icon;
            const subId = `admin-sub-${i}`;
            return (
              <li key={s.label} className={active && !collapsed ? "rounded-lg bg-white/[0.06]" : ""}>
                <div className="relative flex items-center">
                  <Link
                    href={s.href}
                    aria-current={active && path === s.href.split("?")[0] && !search.toString() ? "page" : undefined}
                    title={collapsed ? `${s.label}${count ? ` (${count})` : ""}` : undefined}
                    className={`relative flex min-h-10 min-w-0 flex-1 items-center gap-3 rounded-lg text-sm transition-colors focus-visible:outline-2 focus-visible:outline-signal ${
                      collapsed ? "justify-center px-2" : "pl-3 pr-10"
                    } ${active ? "font-semibold text-white" : "text-white/75 hover:bg-white/5 hover:text-white"} ${active && collapsed ? "bg-white/10" : ""}`}
                  >
                    {active && <span aria-hidden className="absolute inset-y-2 left-0 w-[3px] rounded-full bg-signal" />}
                    <Icon aria-hidden className={`h-[18px] w-[18px] shrink-0 ${active ? "text-signal" : ""}`} />
                    {collapsed ? <span className="sr-only">{s.label}</span> : <span className="min-w-0 flex-1 truncate">{s.label}</span>}
                    {!expanded && <Count n={count} dot={collapsed} />}
                  </Link>
                  {!collapsed && s.children.length > 1 && (
                    <button
                      type="button"
                      onClick={() => toggle(i)}
                      aria-expanded={expanded}
                      aria-controls={subId}
                      aria-label={`${expanded ? "Hide" : "Show"} ${s.label} pages`}
                      className="absolute right-1 grid h-8 w-8 place-items-center rounded-md text-white/50 hover:bg-white/10 hover:text-white focus-visible:outline-2 focus-visible:outline-signal"
                    >
                      <ChevronDown aria-hidden className={`h-4 w-4 transition-transform ${expanded ? "rotate-180" : ""}`} />
                    </button>
                  )}
                </div>
                {expanded && s.children.length > 1 && (
                  <ul id={subId} className="pb-2 pl-[2.6rem] pr-2 pt-0.5">
                    {s.children.map((c) => {
                      const on = sub === c.href;
                      const n = c.badge ? badges[c.badge] ?? 0 : 0;
                      return (
                        <li key={c.href}>
                          <Link
                            href={c.href}
                            aria-current={on ? "page" : undefined}
                            className={`flex min-h-8 items-center gap-2 rounded-md px-2.5 py-1.5 text-[13px] transition-colors focus-visible:outline-2 focus-visible:outline-signal ${
                              on ? "bg-white/10 font-semibold text-white" : "text-white/65 hover:bg-white/5 hover:text-white"
                            }`}
                          >
                            <span className="min-w-0 flex-1 truncate">{c.label}</span>
                            <Count n={n} />
                          </Link>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </li>
            );
          })}
        </ul>
      </nav>
    </>
  );
}

const SEARCH_GROUPS: { key: keyof AdminSearchResult; label: string; perm: Perm; list: string; icon: LucideIcon }[] = [
  { key: "orders", label: "Orders", perm: "orders", list: "/dashboard/orders", icon: ShoppingBag },
  { key: "products", label: "Products", perm: "lots", list: "/dashboard/lots", icon: Boxes },
  { key: "customers", label: "Customers", perm: "customers", list: "/dashboard/customers", icon: Users },
];

/** Search box with live results across orders, products and customers (arrow keys + Enter to open). */
function GlobalSearch({ perms, autoFocus, onDone }: { perms: Perm[]; autoFocus?: boolean; onDone?: () => void }) {
  const router = useRouter();
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(false);
  const [res, setRes] = useState<AdminSearchResult | null>(null);
  const [cursor, setCursor] = useState(-1);
  const [pending, start] = useTransition();
  const listId = useId();
  const box = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const seq = useRef(0);
  const groups = SEARCH_GROUPS.filter((g) => perms.includes(g.perm));
  const term = q.trim();

  // "/" focuses the search from anywhere (unless typing in a field).
  useEffect(() => {
    if (onDone) return;
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement;
      if (e.key !== "/" || e.metaKey || e.ctrlKey || t.closest("input, textarea, select, [contenteditable=true]")) return;
      e.preventDefault();
      input.current?.focus();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onDone]);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => !box.current?.contains(e.target as Node) && setOpen(false);
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, [open]);

  useEffect(() => {
    setCursor(-1);
    if (term.length < 2) {
      setRes(null);
      return;
    }
    const id = ++seq.current;
    const timer = setTimeout(() => {
      start(async () => {
        const r = await adminSearch(term);
        if (id === seq.current) setRes(r);
      });
    }, 220);
    return () => clearTimeout(timer);
  }, [term]);

  // Flat list of every row (hits, then "see all" links) for arrow-key navigation.
  const rows: { href: string; key: string }[] = [];
  for (const g of groups) for (const h of res?.[g.key] ?? []) rows.push({ href: h.href, key: `${g.key}:${h.id}` });
  for (const g of groups) rows.push({ href: `${g.list}?q=${encodeURIComponent(term)}`, key: `all:${g.key}` });
  const go = (href: string) => {
    setOpen(false);
    setQ("");
    onDone?.();
    router.push(href);
  };
  const idx = (key: string) => rows.findIndex((r) => r.key === key);
  const total = res ? groups.reduce((a, g) => a + res[g.key].length, 0) : 0;
  const placeholder = `Search ${groups.map((g) => g.label.toLowerCase()).join(", ").replace(/, ([^,]*)$/, " and $1")}…`;

  return (
    <div ref={box} role="search" className="relative">
      <Search aria-hidden className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
      <input
        ref={input}
        type="search"
        value={q}
        autoFocus={autoFocus}
        onChange={(e) => {
          setQ(e.target.value);
          setOpen(true);
        }}
        onFocus={() => setOpen(true)}
        onKeyDown={(e) => {
          if (e.key === "Escape") {
            setOpen(false);
            onDone?.();
          } else if (e.key === "ArrowDown" && term) {
            e.preventDefault();
            setOpen(true);
            setCursor((c) => Math.min(rows.length - 1, c + 1));
          } else if (e.key === "ArrowUp" && term) {
            e.preventDefault();
            setCursor((c) => Math.max(-1, c - 1));
          } else if (e.key === "Enter" && term) {
            e.preventDefault();
            go(rows[cursor >= 0 ? cursor : 0]?.href ?? `${groups[0].list}?q=${encodeURIComponent(term)}`);
          }
        }}
        placeholder={placeholder}
        aria-label="Search the admin"
        role="combobox"
        aria-autocomplete="list"
        aria-controls={listId}
        aria-expanded={open && !!term}
        aria-activedescendant={cursor >= 0 && rows[cursor] ? `${listId}-${cursor}` : undefined}
        className="w-full rounded-lg border border-[#cfd4dc] bg-[#fbfaf7] py-2 pl-9 pr-14 text-sm outline-none transition-[border-color,box-shadow,background-color] hover:border-[#aab1bd] focus:border-signal focus:bg-white focus:ring-3 focus:ring-signal/20"
      />
      <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2">
        {pending ? (
          <Loader2 aria-hidden className="h-4 w-4 animate-spin text-muted" />
        ) : (
          !q && !onDone && <kbd className="hidden rounded border border-[#d9d3c4] bg-white px-1.5 font-sans text-[11px] text-muted lg:inline">/</kbd>
        )}
      </span>
      {open && term && (
        <div
          id={listId}
          role="listbox"
          aria-label="Search results"
          className="pp-pop absolute border border-[#e6e0d2] shadow-[0_18px_40px_-20px_rgba(13,37,61,0.45)] left-0 right-0 top-full z-50 mt-1 max-h-[min(70vh,32rem)] overflow-y-auto overscroll-contain rounded-xl bg-white py-1 text-sm"
          data-lenis-prevent
        >
          {term.length < 2 ? (
            <p className="px-4 py-3 text-xs text-muted">Keep typing…</p>
          ) : (
            <>
              {res && total === 0 && !pending && <p className="px-4 py-3 text-sm text-muted">Nothing matches “{term}”.</p>}
              {groups.map((g) => {
                const hits = res?.[g.key] ?? [];
                if (!hits.length) return null;
                return (
                  <div key={g.key} role="group" aria-label={g.label} className="py-1">
                    <p className="px-4 pb-1 pt-2 text-[11px] font-semibold uppercase tracking-wider text-muted">{g.label}</p>
                    {hits.map((h) => {
                      const i = idx(`${g.key}:${h.id}`);
                      return <SearchRow key={h.id} hit={h} icon={g.icon} id={`${listId}-${i}`} active={cursor === i} onPick={() => go(h.href)} kind={g.key} />;
                    })}
                  </div>
                );
              })}
              <div className="mt-1 border-t border-[#eee8db] pt-1">
                {groups.map((g) => {
                  const i = idx(`all:${g.key}`);
                  return (
                    <button
                      key={g.key}
                      id={`${listId}-${i}`}
                      role="option"
                      aria-selected={cursor === i}
                      type="button"
                      onMouseDown={(e) => e.preventDefault()}
                      onClick={() => go(rows[i].href)}
                      className={`flex w-full items-center gap-2 px-4 py-2 text-left text-xs text-muted hover:bg-sand ${cursor === i ? "bg-sand" : ""}`}
                    >
                      <Search aria-hidden className="h-3.5 w-3.5 shrink-0" />
                      <span className="min-w-0 truncate">
                        All {g.label.toLowerCase()} matching <strong className="text-ink">“{term}”</strong>
                      </span>
                    </button>
                  );
                })}
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}

function SearchRow({ hit, icon: Icon, id, active, onPick, kind }: { hit: AdminSearchHit; icon: LucideIcon; id: string; active: boolean; onPick: () => void; kind: string }) {
  return (
    <button
      id={id}
      type="button"
      role="option"
      aria-selected={active}
      onMouseDown={(e) => e.preventDefault()}
      onClick={onPick}
      className={`flex w-full items-center gap-3 px-4 py-2 text-left hover:bg-sand ${active ? "bg-sand" : ""}`}
    >
      {hit.image ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={hit.image} alt="" width={36} height={36} className="h-9 w-9 shrink-0 rounded-md object-cover" loading="lazy" />
      ) : (
        <span className="grid h-9 w-9 shrink-0 place-items-center rounded-md bg-sand text-ink">
          <Icon aria-hidden className="h-4 w-4" />
        </span>
      )}
      <span className="min-w-0 flex-1">
        <span className={`block truncate font-semibold ${kind === "orders" ? "font-mono text-xs" : ""}`}>{hit.title}</span>
        <span className="block truncate text-xs text-muted">{hit.detail}</span>
      </span>
      <span className="hidden shrink-0 flex-col items-end gap-1 sm:flex">
        {hit.meta && <span className="text-xs font-semibold tabular-nums">{hit.meta}</span>}
        {kind === "orders" && hit.status && <StatusPill status={hit.status} />}
        {kind === "products" && hit.status && hit.status !== "ACTIVE" && <Badge tone="neutral">{hit.status === "SOLD_OUT" ? "Sold out" : "Draft"}</Badge>}
      </span>
    </button>
  );
}

const ADD_NEW: { href: string; label: string; hint: string; icon: LucideIcon; perm: Perm | "owner" }[] = [
  { href: "/dashboard/new", label: "Product", hint: "List a new lot", icon: Boxes, perm: "lots" },
  { href: "/dashboard/promotions#new", label: "Coupon", hint: "Discount code", icon: TicketPercent, perm: "promotions" },
  { href: "/dashboard/categories/new", label: "Category", hint: "Group products", icon: FolderTree, perm: "lots" },
  { href: "/dashboard/content/new", label: "Page or post", hint: "Blog, guide or page", icon: FileText, perm: "content" },
  { href: "/dashboard/staff", label: "Staff member", hint: "Invite a teammate", icon: UserCog, perm: "staff" },
];

function AddNewMenu({ role, perms }: { role: string; perms: Perm[] }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const menuId = useId();
  const items = ADD_NEW.filter((i) => navAllowed(i, role, perms));
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => !ref.current?.contains(e.target as Node) && setOpen(false);
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);
  if (!items.length) return null;
  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={menuId}
        className="inline-flex h-10 items-center gap-1.5 rounded-lg bg-ink px-3 text-sm font-semibold text-white transition hover:bg-ink/90 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-signal"
      >
        <Plus aria-hidden className="h-4 w-4" />
        <span className="hidden sm:inline">Add new</span>
        <span className="sr-only sm:hidden">Add new</span>
        <ChevronDown aria-hidden className={`hidden h-3.5 w-3.5 opacity-70 transition-transform sm:block ${open ? "rotate-180" : ""}`} />
      </button>
      {open && (
        <div id={menuId} role="menu" className="pp-pop absolute border border-[#e6e0d2] shadow-[0_18px_40px_-20px_rgba(13,37,61,0.45)] right-0 z-50 mt-2 w-60 max-w-[calc(100vw-1.5rem)] rounded-xl bg-white p-1.5 text-sm">
          {items.map((i) => (
            <Link key={i.href} role="menuitem" href={i.href} onClick={() => setOpen(false)} className="flex items-center gap-3 rounded-lg px-3 py-2 hover:bg-sand focus-visible:bg-sand focus-visible:outline-none">
              <span className="grid h-8 w-8 shrink-0 place-items-center rounded-md bg-sand text-ink">
                <i.icon aria-hidden className="h-4 w-4" />
              </span>
              <span className="min-w-0">
                <span className="block font-semibold">{i.label}</span>
                <span className="block truncate text-xs text-muted">{i.hint}</span>
              </span>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}

function UserMenu({ user }: { user: ShellUser }) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);
  const menuId = useId();
  const role = ROLE_INFO[asRole(user.role)];
  const initials = user.name.split(/\s+/).map((w) => w[0]).join("").slice(0, 2).toUpperCase() || "?";

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => !ref.current?.contains(e.target as Node) && setOpen(false);
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={menuId}
        aria-label={`Account menu for ${user.name}`}
        className="flex items-center gap-2 rounded-full p-1 pr-1 hover:bg-sand focus-visible:outline-2 focus-visible:outline-signal lg:pr-3"
      >
        <span className="grid h-8 w-8 place-items-center rounded-full bg-signal font-display text-xs font-bold text-white">{initials}</span>
        <span className="hidden text-left leading-tight lg:block">
          <span className="block max-w-[10rem] truncate text-sm font-semibold">{user.name}</span>
          <span className="text-[11px] text-muted">{role.label}</span>
        </span>
      </button>
      {open && (
        <div id={menuId} role="menu" className="pp-pop absolute border border-[#e6e0d2] shadow-[0_18px_40px_-20px_rgba(13,37,61,0.45)] right-0 z-50 mt-2 w-64 max-w-[calc(100vw-1.5rem)] rounded-xl bg-white p-2 text-sm">
          <div className="px-3 py-2">
            <p className="truncate font-semibold">{user.name}</p>
            <p className="truncate text-xs text-muted">{user.email}</p>
            <Badge tone={role.tone} className="mt-2">{role.label}</Badge>
          </div>
          <div className="my-1 border-t border-[#eee8db]" />
          <Link role="menuitem" href="/" target="_blank" className="flex items-center gap-2 rounded-lg px-3 py-2 hover:bg-sand" onClick={() => setOpen(false)}>
            <ExternalLink aria-hidden className="h-4 w-4 text-muted" /> View site
          </Link>
          <Link role="menuitem" href="/account" className="flex items-center gap-2 rounded-lg px-3 py-2 hover:bg-sand" onClick={() => setOpen(false)}>
            <User aria-hidden className="h-4 w-4 text-muted" /> My account
          </Link>
          <form action={logout}>
            <button role="menuitem" className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-muted hover:bg-sand">
              <LogOut aria-hidden className="h-4 w-4" /> Sign out
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
