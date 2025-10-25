import en from "../i18n/en.json";
import es from "../i18n/es.json";

export const t = (key: string, locale: "en" | "es" = "en") => {
  const dict = (locale?.toLowerCase?.() === "es" ? (es as any) : (en as any)) || {};

  // 1) try nested path: "badge.LEAD" -> dict.badge.LEAD
  const byPath = key.split(".").reduce<any>((acc, k) => (
    acc !== undefined && acc !== null ? acc[k] : undefined
  ), dict);
  if (byPath !== undefined) return String(byPath);

  // 2) try flat key: dict["badge.LEAD"]
  if (dict[key] !== undefined) return String(dict[key]);

  // 3) fallback
  return key;
};