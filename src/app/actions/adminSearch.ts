"use server";

import { getStaffUser } from "@/lib/auth";
import { inventoryScope } from "@/lib/admin-scope";
import { getStore } from "@/lib/store";
import { can } from "@/lib/permissions";
import { db } from "@/lib/db";
import { CI } from "@/lib/dbText";
import { NOT_PLACEHOLDER } from "@/lib/guest";
import { lotCover } from "@/lib/lotImages";

export type AdminSearchHit = { id: string; href: string; title: string; detail: string; meta?: string; image?: string; status?: string };
export type AdminSearchResult = { orders: AdminSearchHit[]; products: AdminSearchHit[]; customers: AdminSearchHit[] };

const EMPTY: AdminSearchResult = { orders: [], products: [], customers: [] };
const TAKE = 5;
const usd = (c: number) => `$${(c / 100).toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;

/** Admin top-bar search: a few orders, products and customers matching `raw`, limited to what the user may open. */
export async function adminSearch(raw: string): Promise<AdminSearchResult> {
  const user = await getStaffUser();
  if (!user) return EMPTY;
  const q = String(raw ?? "").trim().slice(0, 80);
  if (q.length < 2) return EMPTY;
  const like = { contains: q, ...CI };
  const seller = can(user.role, "lots") ? await getStore() : null;

  const [orders, lots, people] = await Promise.all([
    can(user.role, "orders")
      ? db.order.findMany({
          where: {
            OR: [
              { number: like },
              { shipName: like },
              { poNumber: like },
              { trackingNo: like },
              { user: { OR: [{ name: like }, { email: like }, { businessName: like }] } },
            ],
          },
          orderBy: { createdAt: "desc" },
          take: TAKE,
          select: { id: true, number: true, status: true, totalCents: true, createdAt: true, user: { select: { name: true, businessName: true } } },
        })
      : [],
    seller
      ? db.lot.findMany({
          where: {
            ...inventoryScope(user.role, seller.id),
            OR: [{ title: like }, { slug: like }, { brand: like }, { manifest: { some: { sku: like } } }],
          },
          orderBy: [{ status: "asc" }, { createdAt: "desc" }],
          take: TAKE,
          select: { id: true, slug: true, title: true, images: true, status: true, available: true, priceCents: true, category: { select: { name: true, slug: true } } },
        })
      : [],
    can(user.role, "customers")
      ? db.user.findMany({
          where: {
            ...NOT_PLACEHOLDER,
            role: { notIn: ["ADMIN", "MANAGER", "EDITOR"] },
            OR: [{ name: like }, { email: like }, { businessName: like }, { phone: like }],
          },
          orderBy: { createdAt: "desc" },
          take: TAKE,
          select: { id: true, name: true, email: true, businessName: true, role: true },
        })
      : [],
  ]);

  return {
    orders: orders.map((o) => ({
      id: o.id,
      href: `/dashboard/orders/${o.id}`,
      title: o.number,
      detail: o.user.businessName || o.user.name,
      meta: usd(o.totalCents),
      status: o.status,
    })),
    products: lots.map((l) => ({
      id: l.id,
      href: `/dashboard/lots/${l.id}`,
      title: l.title,
      detail: `${l.category?.name ?? "Uncategorized"} · ${l.available} in stock`,
      meta: usd(l.priceCents),
      image: lotCover(l, 96, 1).src,
      status: l.status,
    })),
    customers: people.map((p) => ({
      id: p.id,
      href: `/dashboard/customers/${p.id}`,
      title: p.businessName || p.name,
      detail: p.businessName ? `${p.name} · ${p.email}` : p.email,
      meta: p.role === "GUEST" ? "Guest" : undefined,
    })),
  };
}
