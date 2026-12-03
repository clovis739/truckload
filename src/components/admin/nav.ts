import {
  BarChart3,
  Boxes,
  FileText,
  LayoutDashboard,
  Settings2,
  ShoppingBag,
  TicketPercent,
  Users,
  type LucideIcon,
} from "lucide-react";
import type { Perm } from "@/lib/permissions";

/** Cookie holding the sidebar state ("collapsed" | "open"), read by the admin layout to avoid a flash. */
export const NAV_COOKIE = "pp_admin_nav";

/** Keys of the cheap counts shown as sidebar badges (computed in src/app/dashboard/layout.tsx). */
export type BadgeKey = "inbox" | "orders";
export type NavBadges = Partial<Record<BadgeKey, number>>;

/** "owner" = ADMIN role only; omitted = any staff. */
type NavPerm = Perm | "owner";

export type AdminNavLink = {
  href: string;
  label: string;
  perm?: NavPerm;
  badge?: BadgeKey;
  /** Match only the exact path (not sub-paths). */
  exact?: boolean;
  /** Extra path prefixes that count as this link (e.g. lot edit pages under "All products"). */
  also?: string[];
};

/** A top-level section of the sidebar (WooCommerce style): an icon, a landing page and its sub-pages. */
export type AdminNavSection = AdminNavLink & { icon: LucideIcon; children: AdminNavLink[] };

/**
 * Admin sidebar, laid out like WooCommerce: Dashboard, Orders, Products, Customers, Coupons, Reports,
 * Content, Settings. Keep hrefs under /dashboard. Links the user lacks the permission for are hidden; the
 * page itself must still guard with requireStaff(perm).
 */
export const ADMIN_NAV: AdminNavSection[] = [
  {
    href: "/dashboard",
    label: "Dashboard",
    icon: LayoutDashboard,
    exact: true,
    also: ["/dashboard/inbox"],
    badge: "inbox",
    children: [
      { href: "/dashboard", label: "Home", exact: true },
      { href: "/dashboard/inbox", label: "Inbox", perm: "inbox", badge: "inbox" },
    ],
  },
  {
    href: "/dashboard/orders",
    label: "Orders",
    icon: ShoppingBag,
    perm: "orders",
    badge: "orders",
    children: [
      { href: "/dashboard/orders", label: "All orders", perm: "orders" },
      { href: "/dashboard/orders?status=UNPAID", label: "Awaiting payment", perm: "orders" },
      { href: "/dashboard/orders?status=PENDING", label: "To confirm", perm: "orders", badge: "orders" },
      { href: "/dashboard/orders?status=CONFIRMED", label: "To ship", perm: "orders" },
    ],
  },
  {
    href: "/dashboard/lots",
    label: "Products",
    icon: Boxes,
    perm: "lots",
    also: ["/dashboard/new", "/dashboard/categories"],
    children: [
      { href: "/dashboard/lots", label: "All products", perm: "lots" },
      { href: "/dashboard/new", label: "Add new", perm: "lots" },
      { href: "/dashboard/categories", label: "Categories", perm: "lots", exact: true, also: ["/dashboard/categories/new"] },
      { href: "/dashboard/categories/brands", label: "Brands", perm: "lots" },
      { href: "/dashboard/lots?stock=low", label: "Low stock", perm: "lots" },
    ],
  },
  {
    href: "/dashboard/customers",
    label: "Customers",
    icon: Users,
    perm: "customers",
    children: [
      { href: "/dashboard/customers", label: "All customers", perm: "customers" },
      { href: "/dashboard/inbox?tab=certs", label: "Resale certificates", perm: "inbox" },
    ],
  },
  {
    href: "/dashboard/promotions",
    label: "Coupons",
    icon: TicketPercent,
    perm: "promotions",
    children: [
      { href: "/dashboard/promotions", label: "All coupons", perm: "promotions" },
      { href: "/dashboard/promotions#new", label: "Add coupon", perm: "promotions" },
    ],
  },
  {
    href: "/dashboard/analytics",
    label: "Reports",
    icon: BarChart3,
    perm: "analytics",
    also: ["/dashboard/activity"],
    children: [
      { href: "/dashboard/analytics", label: "Sales & traffic", perm: "analytics" },
      { href: "/dashboard/activity", label: "Activity log", perm: "activity" },
    ],
  },
  {
    href: "/dashboard/content",
    label: "Content",
    icon: FileText,
    perm: "content",
    also: ["/dashboard/media"],
    children: [
      { href: "/dashboard/content", label: "Pages & posts", perm: "content" },
      { href: "/dashboard/content/new", label: "Add new", perm: "content" },
      { href: "/dashboard/media", label: "Media", perm: "media" },
    ],
  },
  {
    href: "/dashboard/site",
    label: "Settings",
    icon: Settings2,
    perm: "site",
    also: ["/dashboard/settings", "/dashboard/staff"],
    children: [
      { href: "/dashboard/site", label: "Overview", perm: "site", exact: true },
      // Commerce-owned page (minimum order, store bio). Name/location live in Business profile.
      { href: "/dashboard/settings", label: "General", perm: "owner" },
      { href: "/dashboard/site/business", label: "Business profile", perm: "site" },
      { href: "/dashboard/site/checkout", label: "Payments & checkout", perm: "site" },
      { href: "/dashboard/site/whatsapp-groups", label: "WhatsApp & chat", perm: "site" },
      { href: "/dashboard/site/homepage", label: "Homepage", perm: "site" },
      { href: "/dashboard/site/about", label: "About page", perm: "site" },
      { href: "/dashboard/site/contact", label: "Contact page", perm: "site" },
      { href: "/dashboard/site/faqs", label: "FAQs", perm: "site" },
      { href: "/dashboard/site/navigation", label: "Menus", perm: "site" },
      { href: "/dashboard/site/announcement", label: "Announcement bar", perm: "site" },
      { href: "/dashboard/site/seo", label: "SEO", perm: "site" },
      { href: "/dashboard/site/translations", label: "Translations", perm: "site" },
      { href: "/dashboard/staff", label: "Staff & roles", perm: "staff" },
    ],
  },
];

export function navAllowed(item: { perm?: NavPerm }, role: string, perms: readonly Perm[]) {
  if (!item.perm) return true;
  if (item.perm === "owner") return role === "ADMIN";
  return perms.includes(item.perm);
}

/**
 * Sections (and their children) this user may open. A section whose own page is off-limits still shows
 * when one of its children is allowed, landing on that child (e.g. a staff member with only "staff").
 */
export function visibleNav(role: string, perms: readonly Perm[]): AdminNavSection[] {
  const out: AdminNavSection[] = [];
  for (const s of ADMIN_NAV) {
    const children = s.children.filter((c) => navAllowed(c, role, perms));
    if (!children.length) continue;
    const ok = navAllowed(s, role, perms);
    out.push({ ...s, href: ok ? s.href : children[0].href.split(/[?#]/)[0], children });
  }
  return out;
}

const pathOf = (href: string) => href.split(/[?#]/)[0];
const under = (path: string, prefix: string) => path === prefix || path.startsWith(`${prefix}/`);

/** Whether the section is the one being viewed. */
export function sectionActive(s: AdminNavSection, path: string) {
  if (s.exact ? path === s.href : under(path, s.href)) return true;
  return (s.also ?? []).some((p) => under(path, p)) || s.children.some((c) => under(path, pathOf(c.href)) && pathOf(c.href) !== "/dashboard");
}

/**
 * Which child link of a section matches the current URL. Query-string children (e.g. ?status=PENDING)
 * win when their params match; otherwise the longest matching path.
 */
export function activeChild(s: AdminNavSection, path: string, search: URLSearchParams): string | undefined {
  let best: { href: string; score: number } | undefined;
  for (const c of s.children) {
    const [cp, rest = ""] = c.href.split("?");
    const p = cp.split("#")[0];
    const pathOk = c.exact ? path === p : under(path, p) || (c.also ?? []).some((a) => under(path, a));
    if (!pathOk || c.href.includes("#")) continue;
    const want = new URLSearchParams(rest.split("#")[0]);
    let paramsOk = true;
    want.forEach((v, k) => {
      if (search.get(k) !== v) paramsOk = false;
    });
    if (!paramsOk) continue;
    // A bare list link shouldn't light up while a filtered child matches the same page.
    const score = p.length * 10 + [...want.keys()].length * 1000 + (path === p ? 1 : 0);
    if (!best || score > best.score) best = { href: c.href, score };
  }
  return best?.href;
}

/** Label of the page being viewed, for the phone top bar. */
export function currentNavLabel(path: string) {
  for (const s of ADMIN_NAV) {
    if (!sectionActive(s, path)) continue;
    const child = activeChild(s, path, new URLSearchParams());
    const c = s.children.find((x) => x.href === child);
    return c && c.label !== "Home" && !c.label.startsWith("All ") && c.label !== "Overview" ? c.label : s.label;
  }
  return "Admin";
}
