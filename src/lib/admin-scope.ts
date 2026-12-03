/** Owners manage the full platform; other staff retain their current store scope. Check permissions first. */
export function inventoryScope(role: string, sellerId: string): { sellerId?: string } {
  return role === "ADMIN" ? {} : { sellerId };
}

export function promotionScope(role: string, sellerId: string) {
  return role === "ADMIN" ? {} : { OR: [{ sellerId }, { sellerId: null }] };
}
