type Provenance = { id?: string; slug?: string; externalSku?: string | null; externalUrl?: string | null; images?: string | string[] };
const JAX_HOST = "jaxwholesaleliquidation.com";

export function isJaxInventory(product: Provenance, legacyIds: ReadonlySet<string> = new Set()): boolean {
  if (product.id && legacyIds.has(product.id)) return true;
  if (/^JAX-/i.test(product.externalSku ?? "") || /^jax-/i.test(product.slug ?? "")) return true;
  const urls = [product.externalUrl ?? "", ...(Array.isArray(product.images) ? product.images : (product.images ?? "").split(/\r?\n/))];
  return urls.some(value => {
    try { const host = new URL(value).hostname.toLowerCase(); return host === JAX_HOST || host.endsWith(`.${JAX_HOST}`); }
    catch { return false; }
  });
}
