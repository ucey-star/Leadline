export async function lookup(address: string, locale: "en" | "es" = "en") {
  const url = new URL("http://localhost:8000/v1/lookup");
  url.searchParams.set("address", address);
  url.searchParams.set("locale", locale);
  const r = await fetch(url.toString(), { cache: "no-store" });
  if (!r.ok) throw new Error(await r.text());
  return r.json();
}

export async function suggest(prefix: string, limit = 8) {
  const url = new URL("http://localhost:8000/v1/suggest");
  url.searchParams.set("prefix", prefix);
  url.searchParams.set("limit", String(limit));
  const r = await fetch(url.toString(), { cache: "no-store" });
  if (!r.ok) throw new Error(await r.text());
  return r.json() as Promise<{ items: { address: string; lat?: number; lng?: number }[] }>;
}