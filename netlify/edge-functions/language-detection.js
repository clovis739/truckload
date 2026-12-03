import { isLocale, isLocalizablePath, localizeHref, LOCALE_COOKIE } from "../../src/i18n/config.ts";
import { canDetectLocale, detectedLocale, COUNTRY_HEADER, LOCALE_PATH_HEADER, LOCALE_PREFERENCE_HEADER } from "../../src/i18n/detection.ts";

/** Netlify invokes this after framework middleware, with the platform's IP-derived country. */
export default async function languageDetection(request, context) {
  const headers = new Headers(request.headers);
  headers.delete(COUNTRY_HEADER);
  headers.delete("x-vercel-ip-country");
  headers.delete("cf-ipcountry");
  const rawCountry = context.geo?.country?.code;
  const country = typeof rawCountry === "string" ? rawCountry.toUpperCase() : "";
  if (/^[A-Z]{2}$/.test(country)) headers.set(COUNTRY_HEADER, country);
  const forwarded = new Request(request, { headers });
  const url = new URL(request.url);
  const path = headers.get(LOCALE_PATH_HEADER) ?? url.pathname;
  const originalPreference = headers.get(LOCALE_PREFERENCE_HEADER);
  const cookiePreference = (headers.get("cookie") ?? "").split(";").map(part => part.trim()).find(part => part.startsWith(`${LOCALE_COOKIE}=`))?.split("=")[1];
  const preference = originalPreference ?? cookiePreference;

  if (request.method !== "GET" || !isLocalizablePath(path) || path === "/es" || path.startsWith("/es/") || isLocale(preference) || !canDetectLocale(headers)) return context.next(forwarded);
  const locale = detectedLocale(headers);
  const cookie = `${LOCALE_COOKIE}=${locale}; Path=/; Max-Age=31536000; SameSite=Lax${url.protocol === "https:" ? "; Secure" : ""}`;
  if (locale === "es") {
    url.pathname = localizeHref(path, locale);
    return new Response(null, { status: 307, headers: { Location: url.href, "Set-Cookie": cookie, "Cache-Control": "private, no-store" } });
  }
  const response = await context.next(forwarded);
  if (response.status >= 400) return response;
  const responseHeaders = new Headers(response.headers);
  responseHeaders.append("Set-Cookie", cookie);
  responseHeaders.set("Cache-Control", "private, no-store");
  return new Response(response.body, { status: response.status, statusText: response.statusText, headers: responseHeaders });
}
