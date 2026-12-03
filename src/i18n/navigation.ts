import { localizeHref, stripLocale, type Locale } from "./config";

/** Explicit selections override IP detection and preserve filters and pagination. */
export function languageSwitchHref(locale: Locale, path: string, search: string): string {
  const query = new URLSearchParams(search);
  query.set("lang", locale);
  return `${localizeHref(stripLocale(path || "/"), locale)}?${query.toString()}`;
}
