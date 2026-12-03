import { DEFAULT_LOCALE, isLocale, type Locale } from "./config.ts";

/** Spanish is available for these countries/territories; other known locations use English. */
const SPANISH_COUNTRIES = new Set(["AR", "BO", "CL", "CO", "CR", "CU", "DO", "EC", "ES", "GQ", "GT", "HN", "MX", "NI", "PA", "PE", "PR", "PY", "SV", "UY", "VE"]);
export const COUNTRY_HEADER = "x-site-country";
export const LOCALE_PATH_HEADER = "x-site-language-path";
export const LOCALE_PREFERENCE_HEADER = "x-site-language-preference";

export function countryFromHeaders(headers: Headers): string | undefined {
  // Netlify's edge function overwrites x-site-country with context.geo.country.code.
  // Other supported hosts provide their own IP-country headers. These hints never authorize access.
  for (const name of [COUNTRY_HEADER, "x-vercel-ip-country", "cf-ipcountry"]) {
    const country = headers.get(name)?.trim().toUpperCase();
    if (country && /^[A-Z]{2}$/.test(country) && !["XX", "ZZ"].includes(country)) return country;
  }
  return undefined;
}

export function browserLocale(acceptLanguage: string | null): Locale {
  const choices = (acceptLanguage ?? "").slice(0, 2048).split(",").map((part, index) => {
    const [tag, ...params] = part.trim().toLowerCase().split(";");
    const quality = params.find(param => param.trim().startsWith("q="));
    const q = quality ? Number(quality.trim().slice(2)) : 1;
    return { locale: tag.split("-")[0], q, index };
  }).filter(choice => isLocale(choice.locale) && Number.isFinite(choice.q) && choice.q > 0 && choice.q <= 1)
    .sort((a, b) => b.q - a.q || a.index - b.index);
  const preferred = choices[0]?.locale;
  return isLocale(preferred) ? preferred : DEFAULT_LOCALE;
}

export function detectedLocale(headers: Headers): Locale {
  const country = countryFromHeaders(headers);
  return country ? SPANISH_COUNTRIES.has(country) ? "es" : "en" : browserLocale(headers.get("accept-language"));
}

/** Only human page navigations should remember a preference or redirect based on IP. */
export function canDetectLocale(headers: Headers): boolean {
  if (headers.has("next-action") || headers.has("next-router-prefetch") || headers.get("purpose") === "prefetch" || headers.get("sec-purpose")?.includes("prefetch")) return false;
  return !/bot|crawler|spider|slurp|facebookexternalhit|bingpreview|preview|lighthouse/i.test(headers.get("user-agent") ?? "");
}
