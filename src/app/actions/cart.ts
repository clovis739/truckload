"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { ensureShopper, getShopper } from "@/lib/guest";
import { purchasePrice } from "@/lib/format";

/** Signed-in buyers and guests both have a cart: guests get one on their first add (no account needed). */
export async function addToCart(formData: FormData) {
  const lotId = String(formData.get("lotId"));
  const qty = Math.max(1, Number(formData.get("quantity") ?? 1));
  const lot = await db.lot.findUnique({ where: { id: lotId } });
  if (!lot || purchasePrice(lot) === null) return;
  const { user } = await ensureShopper();

  const existing = await db.cartItem.findUnique({
    where: { userId_lotId: { userId: user.id, lotId } },
  });
  const quantity = Math.min(lot.available, (existing?.quantity ?? 0) + qty);
  await db.cartItem.upsert({
    where: { userId_lotId: { userId: user.id, lotId } },
    create: { userId: user.id, lotId, quantity },
    update: { quantity },
  });
  revalidatePath("/", "layout");
  // "Buy now" skips the cart page and goes straight to checkout.
  redirect(formData.get("intent") === "buy" ? "/checkout" : "/cart");
}

export async function updateCartItem(formData: FormData) {
  const shopper = await getShopper();
  if (!shopper) redirect("/cart");
  const id = String(formData.get("id"));
  const quantity = Number(formData.get("quantity"));
  const item = await db.cartItem.findFirst({ where: { id, userId: shopper.user.id }, include: { lot: true } });
  if (!item) return;
  if (quantity <= 0) {
    await db.cartItem.delete({ where: { id } });
  } else {
    await db.cartItem.update({ where: { id }, data: { quantity: Math.min(quantity, item.lot.available) } });
  }
  revalidatePath("/", "layout");
}

export type QuickAddState = { ok?: boolean; error?: string; at?: number } | undefined;

/** "Add to cart" from a product card: adds one lot and stays on the page (the header cart count refreshes). */
export async function quickAddToCart(_: QuickAddState, formData: FormData): Promise<QuickAddState> {
  const lotId = String(formData.get("lotId") ?? "");
  const lot = await db.lot.findUnique({ where: { id: lotId } });
  if (!lot || purchasePrice(lot) === null) return { error: "This lot has sold out" };
  const { user } = await ensureShopper();
  const existing = await db.cartItem.findUnique({ where: { userId_lotId: { userId: user.id, lotId } } });
  if (existing && existing.quantity >= lot.available) return { error: `All ${lot.available} in stock are in your cart` };
  const quantity = Math.min(lot.available, (existing?.quantity ?? 0) + 1);
  await db.cartItem.upsert({
    where: { userId_lotId: { userId: user.id, lotId } },
    create: { userId: user.id, lotId, quantity },
    update: { quantity },
  });
  revalidatePath("/", "layout");
  return { ok: true, at: Date.now() };
}
