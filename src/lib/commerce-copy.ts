import replacements from "../content/commerce-copy.json";
const orderedReplacements = Object.entries(replacements).sort(([a], [b]) => b.length - a.length);

/** Update retired checkout/booking wording in saved content while preserving other admin text. */
export function currentCommerceText(text: string): string {
  let updated = text;
  // Longer matches first so a short phrase cannot prevent an exact paragraph replacement.
  for (const [before, after] of orderedReplacements) updated = updated.replaceAll(before, after);
  return updated;
}

export function currentCommerceCopy<T>(value: T): T {
  if (typeof value === "string") return currentCommerceText(value) as T;
  if (Array.isArray(value)) return value.map(currentCommerceCopy) as T;
  if (value && typeof value === "object" && !(value instanceof Date)) return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, currentCommerceCopy(item)])) as T;
  return value;
}
