import Link from "next/link";
import { Logo } from "./Logo";
import { getCurrentUser } from "@/lib/auth";
import { getCartCount } from "@/lib/cart";
import { getGuestUser } from "@/lib/guest";
import { getCategoryGroups } from "@/lib/catalog";
import { logout } from "@/app/actions/auth";
import { initials } from "@/lib/format";
import { MobileNav, type MobileLink } from "./MobileNav";
import { NavDropdown } from "./NavDropdown";
import { getSettings, headerTones, type NavTone } from "@/lib/settings";
import { can, isStaff } from "@/lib/permissions";
import { Heart, LayoutDashboard, LogOut, Search, ShoppingCart } from "lucide-react";
import { getI18n } from "@/i18n/server";
import { LanguageSwitcher } from "./LanguageSwitcher";

const PILL: Record<NavTone, string> = {
  primary: "shrink-0 rounded-full bg-navy px-3 py-1.5 font-semibold text-white hover:bg-ink-2",
  urgent: "shrink-0 rounded-full px-3 py-1.5 font-semibold text-rust hover:bg-sand",
  default: "shrink-0 rounded-full px-3.5 py-1.5 font-medium text-ink transition-colors hover:bg-white hover:text-signal-dark hover:shadow-[0_1px_3px_rgba(0,55,112,0.12)]",
};

/** Storefront header. Quick links (Admin → Site → Navigation) are grouped under "Shop"; DB categories under "Categories" (a mega menu by department group). */
export async function Header() {
  const [user, categoryGroups, settings, { t, lh }] = await Promise.all([getCurrentUser(), getCategoryGroups(), getSettings(), getI18n()]);
  const nav = settings.navigation;
  const tones = headerTones(nav.header);
  const mobileLinks: MobileLink[] = [
    ...nav.header.map((h) => ({ label: h.label, href: lh(h.href), children: (h.children ?? []).map((c) => ({ ...c, href: lh(c.href) })) })),
    ...(nav.mobileExtra ?? []).map((l) => ({ label: l.label, href: lh(l.href), children: [] })),
  ];
  // Three centred drop-downs. Plain quick links from Admin → Site → Navigation are sorted by URL:
  // lot-size pages go under "Lot sizes", everything else under "Shop". Categories come from the database.
  const SIZE_PATHS = ["/truckloads", "/pallets", "/case-packs"];
  const plain = nav.header.filter((h) => !h.children?.length).map((h) => ({ label: h.label, href: lh(h.href) }));
  const sizeLinks = plain.filter((l) => SIZE_PATHS.some((p) => [p, lh(p)].some((q) => l.href === q || l.href.startsWith(`${q}?`))));
  const shopLinks = plain.filter((l) => !sizeLinks.includes(l));
  // Categories mega menu: departments on the left; each category with its sub-category titles as plain links.
  const megaGroups = categoryGroups.map((g) => ({
    key: g.group,
    label: t(g.group),
    links: g.items.map((c) => ({
      label: t(c.name),
      href: lh(`/c/${c.slug}`),
      subs: c.subcategories.filter((sc) => sc.lotCount > 0).map((sc) => ({ label: t(sc.name), href: lh(`/lots?category=${c.slug}&sub=${sc.slug}`) })),
    })),
  }));
  const groupLinks = nav.header.map((item, i) => ({ item: { ...item, href: lh(item.href), children: (item.children ?? []).map((c) => ({ ...c, href: lh(c.href) })) }, i })).filter(({ item }) => item.children?.length);
  // Guests (no account) have a cart too: count theirs when nobody is signed in.
  const cartOwner = user ?? await getGuestUser();
  const cartCount = cartOwner ? await getCartCount(cartOwner.id) : 0;
  const staff = isStaff(user?.role);
  const canInbox = staff && can(user?.role, "inbox");

  // Header style: a thin brand gradient line on top, a soft shadow instead of a hard border, the desktop menu in a
  // light rounded track, and outlined icon buttons.
  return (
    <>
    <header className="relative top-0 z-40 bg-white/90 shadow-[0_1px_0_rgba(0,55,112,0.06),0_10px_30px_-18px_rgba(0,55,112,0.25)] backdrop-blur-md [@media(min-height:560px)]:sticky">
      <div aria-hidden className="h-[3px] bg-linear-to-r from-navy via-signal to-[#7fa6f5]" />
      <div className="container-pp flex h-16 items-center gap-3 sm:gap-4 xl:grid xl:grid-cols-[auto_minmax(0,1fr)_auto] xl:gap-6">
        <Link href={lh("/")} className="min-w-0 shrink justify-self-start text-ink xl:shrink-0"><Logo /></Link>
        {/* Centre: three drop-downs on large screens; the search box takes this spot on tablets. */}
        <div className="hidden min-w-0 items-center justify-center gap-0.5 justify-self-center whitespace-nowrap rounded-full border border-line/70 bg-sand/60 p-1 text-sm xl:flex" aria-label={t("Shop")} role="navigation">
          {shopLinks.length > 0 && (
            <NavDropdown item={{ label: t("Shop"), href: lh("/lots") }} allLabel={t("All lots")} childLinks={shopLinks} className={PILL.default} />
          )}
          {sizeLinks.length > 0 && (
            <NavDropdown item={{ label: t("Lot sizes"), href: lh("/lots") }} showAll={false} childLinks={sizeLinks} className={PILL.default} />
          )}
          {megaGroups.length > 0 && (
            <NavDropdown item={{ label: t("Categories"), href: lh("/categories") }} allLabel={t("Browse all categories")} childLinks={[]} groups={megaGroups} extraLinks={[{ label: t("All lots"), href: lh("/lots") }, ...sizeLinks]} className={PILL.default} />
          )}
          {groupLinks.map(({ item, i }) => (
            <NavDropdown key={`${item.href}-${i}`} item={item} childLinks={item.children ?? []} className={PILL[tones[i]]} />
          ))}
        </div>
        <form action={lh("/search")} className="relative hidden flex-1 md:block xl:hidden">
          <Search aria-hidden className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
          <input name="q" type="search" aria-label={t("Search lots")} placeholder={t("Search products, brands, SKUs…")} className="input rounded-full bg-sand/60 pl-10 focus:bg-white" />
        </form>
        <nav className="relative ml-auto flex shrink-0 items-center gap-1 justify-self-end whitespace-nowrap text-sm font-medium sm:gap-2 xl:ml-0 xl:gap-3">
          {/* Search: icon on small desktops (1024–1279px), full box from 1280px so the bar never wraps. */}
          <Link href={lh("/search")} className="hidden h-10 w-10 place-items-center rounded-full border border-line transition-colors hover:border-signal hover:text-signal-dark xl:grid 2xl:hidden" aria-label={t("Search lots")}>
            <Search aria-hidden className="h-5 w-5" strokeWidth={1.8} />
          </Link>
          <form action={lh("/search")} className="relative hidden 2xl:block 2xl:w-64">
            <Search aria-hidden className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" />
            <input name="q" type="search" aria-label={t("Search lots")} placeholder={t("Search lots…")} className="input rounded-full bg-sand/60 pl-10 focus:bg-white" />
          </form>
          {staff && (
            <Link href="/dashboard" className="hidden items-center gap-1.5 rounded-full bg-sand px-3 py-2 font-semibold hover:bg-line xl:inline-flex">
              <LayoutDashboard aria-hidden className="h-4 w-4" /> {t("Admin")}
            </Link>
          )}
          {user ? (
            <>
              <Link href={lh("/orders")} className="hidden rounded-full px-3 py-2 hover:bg-sand xl:block">{t("My orders")}</Link>
              <Link href={lh("/account/favorites")} className="hidden h-10 w-10 place-items-center rounded-full border border-line transition-colors hover:border-signal hover:text-signal-dark sm:grid" aria-label={t("Saved lots")}>
                <Heart aria-hidden className="h-5 w-5" strokeWidth={1.8} />
              </Link>
              <details className="sm:relative">
                <summary aria-label={t("Account menu")} className="grid h-10 w-10 cursor-pointer list-none place-items-center rounded-full bg-tint font-display text-xs font-bold text-signal-dark">{initials(user.name)}</summary>
                <div className="pp-pop pp-pop-in absolute right-0 mt-2 w-56 max-w-[calc(100vw-2rem)] rounded-xl bg-white p-2 text-sm">
                  <p className="truncate px-3 py-2 text-xs text-muted">{user.businessName ?? user.email}</p>
                  {[["/account", "Account"], ["/orders", "Orders"], ["/account/favorites", "Saved lots"], ["/account/referrals", "Refer a business"], ...(staff ? [["/dashboard", "Admin"]] : []), ...(canInbox ? [["/dashboard/inbox", "Approvals & inbox"]] : [])].map(([href, label]) => (
                    <Link key={href} href={lh(href)} className="block rounded-lg px-3 py-2 hover:bg-sand">{t(label)}</Link>
                  ))}
                  <form action={logout}><button className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-muted hover:bg-sand"><LogOut aria-hidden className="h-4 w-4" /> {t("Sign out")}</button></form>
                </div>
              </details>
            </>
          ) : (
            <>
              <div className="hidden items-center gap-3 sm:flex">
                <Link href={lh("/login")} className="inline-flex h-10 items-center rounded-full px-4 font-semibold hover:bg-sand">{t("Sign in")}</Link>
                <Link href={lh("/register")} className="btn-dark h-10 shrink-0 px-5">{t("Create account")}</Link>
              </div>
            </>
          )}
          <div className="hidden xl:block"><LanguageSwitcher /></div>
          <Link href={lh("/cart")} className="relative grid h-10 w-10 place-items-center rounded-full border border-line transition-colors hover:border-signal hover:text-signal-dark" aria-label={t("Cart")}>
            <ShoppingCart aria-hidden className="h-5 w-5" strokeWidth={1.8} />
            {cartCount > 0 && <span className="absolute -right-1.5 -top-1.5 grid h-5 min-w-5 place-items-center rounded-full bg-signal px-1 text-[11px] font-bold text-white ring-2 ring-white">{cartCount}</span>}
          </Link>
          <MobileNav user={user ? { name: user.name, label: user.businessName ?? user.email, isStaff: staff, canInbox } : null} cartCount={cartCount} links={mobileLinks} categoryGroups={megaGroups} />
        </nav>
      </div>
    </header>
    </>
  );
}
