"use client";

import { useMemo } from "react";
import { Select } from "@/components/ui/Select";
import { COUNTRIES, DEFAULT_COUNTRY } from "@/lib/countries";
import { useI18n } from "@/i18n/client";

/**
 * Country picker for address forms. Submits the English country name (what orders and profiles already store),
 * shows names in the visitor's language: United States, Canada and Mexico first, then A–Z (type a letter to jump).
 * Each option shows the country's flag (public/flags, from the MIT country-flag-icons set).
 * A saved country that isn't in the list (e.g. typed before the list existed) stays selectable.
 */
export function CountrySelect({ id = "shipCountry", name = "shipCountry", defaultValue, required }: { id?: string; name?: string; defaultValue?: string | null; required?: boolean }) {
  const { locale } = useI18n();
  const options = useMemo(() => {
    const coll = new Intl.Collator(locale === "es" ? "es" : "en");
    const pinned = ["US", "CA", "MX"];
    const rank = (code: string) => (pinned.includes(code) ? pinned.indexOf(code) : 99);
    return COUNTRIES.map((c) => ({ code: c.code, value: c.en, label: locale === "es" ? c.es : c.en })).sort(
      (a, b) => rank(a.code) - rank(b.code) || coll.compare(a.label, b.label),
    );
  }, [locale]);
  const saved = (defaultValue ?? "").trim();
  const known = options.some((o) => o.value === saved);
  return (
    <Select id={id} name={name} defaultValue={saved || DEFAULT_COUNTRY} required={required} autoComplete="country-name" className="input">
      {saved && !known && <option value={saved}>{saved}</option>}
      {options.map((o) => (
        <option key={o.value} value={o.value} data-icon={`/flags/${o.code}.svg`}>
          {o.label}
        </option>
      ))}
    </Select>
  );
}
