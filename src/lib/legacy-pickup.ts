/** Display historical pickup times on existing orders; booking is no longer available. */
export function formatVisit(iso: string | Date, locale: "en" | "es" = "en") {
  const date = typeof iso === "string" ? new Date(iso) : iso;
  const lang = locale === "es" ? "es-US" : "en-US";
  const options = { timeZone: "America/New_York" };
  const day = new Intl.DateTimeFormat(lang, { ...options, weekday: "long", month: "short", day: "numeric" }).format(date);
  const time = new Intl.DateTimeFormat(lang, { ...options, hour: "numeric", minute: "2-digit" });
  return `${day} · ${time.format(date)}–${time.format(new Date(date.getTime() + 50 * 60_000))} ET`;
}
