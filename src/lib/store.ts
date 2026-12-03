import "server-only";
import { cache } from "react";
import { cachedPublic } from "./public-cache";
import { db } from "./db";

/**
 * PalletPort is a single-seller store: every lot is sold by the company itself.
 * Internally that company is one row in the Seller table, owned by the admin account.
 */
export const getStore = cache(async () => {
  const store =
    (await db.seller.findFirst({ where: { user: { role: "ADMIN" } }, orderBy: { createdAt: "asc" } })) ??
    (await db.seller.findFirst({ orderBy: { createdAt: "asc" } }));
  if (store) return store;
  // First run with an empty database: create the store record.
  return db.seller.create({
    data: {
      name: process.env.STORE_NAME ?? "PalletPort",
      slug: "store",
      location: process.env.WAREHOUSE_LOCATION ?? "United States",
      bio: "Truckload and pallet liquidation deals, manifested and shipped across the US.",
      verified: true,
      pickup: false, // there is no warehouse pickup
    },
  });
});

/** Public warehouse/company display; transactional callers keep using getStore(). */
export const getPublicStore = cache(cachedPublic(() => getStore(), "public-store"));
