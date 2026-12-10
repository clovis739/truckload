/**
 * SEO audit: crawls every URL in the sitemap and reports missing or weak titles, descriptions, canonicals,
 * Open Graph / Twitter tags, H1s, image alt text and structured data (JSON-LD), plus duplicates and
 * sitemap URLs that redirect, fail or are noindex.
 *
 *   npm run seo:check                          against http://localhost:3000 (npm run dev / npm start)
 *   npm run seo:check -- https://example.com   against another address
 *   npm run seo:check -- http://localhost:3000 /lots/   only URLs containing "/lots/"
 */
const BASE = (process.argv[2] || "http://localhost:3000").replace(/\/+$/, "");
const H = { "x-forwarded-proto": "https", "user-agent": "Mozilla/5.0 (compatible; Googlebot/2.1)" };
const get = async (u) => { const r = await fetch(u, { headers: H, redirect: "manual" }); return { status: r.status, text: await r.text(), loc: r.headers.get("location") }; };
const sm = (await get(`${BASE}/sitemap.xml`)).text;
let urls = [...sm.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => new URL(m[1].replace(/&amp;/g, "&")).pathname + new URL(m[1].replace(/&amp;/g, "&")).search);
urls = [...new Set(urls)];
const only = process.argv[3]; if (only) urls = urls.filter((u) => u.includes(only));
const attr = (html, re) => { const m = html.match(re); return m ? m[1].replace(/&amp;/g, "&").replace(/&#x27;|&#39;/g, "'").replace(/&quot;/g, '"') : null; };
const meta = (html, key) => attr(html, new RegExp(`<meta[^>]+(?:name|property)="${key}"[^>]+content="([^"]*)"`, "i"));
const rows = [];
let i = 0;
async function one(path) {
  const { status, text: h } = await get(BASE + path);
  const title = attr(h, /<title>([^<]*)<\/title>/);
  const desc = meta(h, "description");
  const types = [...h.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].flatMap((m) => { try { const j = JSON.parse(m[1]); return (Array.isArray(j) ? j : [j]).map((x) => [].concat(x["@type"]).join("+")); } catch { return ["BAD_JSON"]; } });
  const h1 = (h.match(/<h1[\s>]/g) || []).length;
  const imgs = [...h.matchAll(/<img\b[^>]*>/g)].map((m) => m[0]);
  const noAlt = imgs.filter((t) => !/\balt=/.test(t)).length;
  rows.push({ path, status, title, tl: title?.length ?? 0, desc, dl: desc?.length ?? 0, canonical: attr(h, /<link rel="canonical" href="([^"]+)"/), ogt: meta(h, "og:title"), ogd: meta(h, "og:description"), ogi: meta(h, "og:image"), ogu: meta(h, "og:url"), tw: meta(h, "twitter:card"), twi: meta(h, "twitter:image"), robots: meta(h, "robots"), hreflang: (h.match(/hrefLang="/gi) || []).length, h1, noAlt, types: types.join(",") });
  if (++i % 50 === 0) console.error(`${i}/${urls.length}`);
}
const q = [...urls];
await Promise.all(Array.from({ length: 6 }, async () => { while (q.length) await one(q.shift()); }));
rows.sort((a, b) => a.path.localeCompare(b.path));
const kind = (p) => p.split("/")[1] === "es" ? "es/" + (p.split("/")[2] || "") : p.split("/")[1] || "home";
const issues = {};
const add = (k, p) => (issues[k] ??= []).push(p);
const seenT = {}, seenD = {};
for (const r of rows) {
  if (r.status !== 200) add(`status ${r.status}`, r.path);
  if (!r.title) add("no title", r.path); else { if (r.tl > 65) add("title > 65", `${r.path} (${r.tl}) ${r.title}`); if (r.tl < 25) add("title < 25", `${r.path} ${r.title}`); (seenT[r.title] ??= []).push(r.path); }
  if (!r.desc) add("no description", r.path); else { if (r.dl < 90) add("desc < 90", `${r.path} (${r.dl}) ${r.desc}`); if (r.dl > 160) add("desc > 160", r.path); (seenD[r.desc] ??= []).push(r.path); }
  if (!r.canonical) add("no canonical", r.path);
  if (!r.ogt || !r.ogd || !r.ogi || !r.ogu) add("og incomplete", r.path);
  if (!r.tw || !r.twi) add("twitter incomplete", r.path);
  if (r.robots && /noindex/.test(r.robots)) add("noindex in sitemap", r.path);
  if (r.h1 !== 1) add(`h1 count ${r.h1}`, r.path);
  if (r.noAlt) add("img without alt", `${r.path} (${r.noAlt})`);
  if (!r.types) add("no JSON-LD", r.path);
}
for (const [t, ps] of Object.entries(seenT)) if (ps.length > 1) add("duplicate title", `${t} :: ${ps.slice(0, 4).join(" ")}${ps.length > 4 ? ` +${ps.length - 4}` : ""}`);
for (const [t, ps] of Object.entries(seenD)) if (ps.length > 1) add("duplicate desc", `${t.slice(0, 60)} :: ${ps.slice(0, 4).join(" ")}${ps.length > 4 ? ` +${ps.length - 4}` : ""}`);
console.log(`Crawled ${rows.length} URLs`);
const byKind = {}; for (const r of rows) byKind[kind(r.path)] = (byKind[kind(r.path)] || 0) + 1; console.log(JSON.stringify(byKind));
for (const [k, list] of Object.entries(issues)) { console.log(`\n## ${k}: ${list.length}`); for (const x of list.slice(0, 25)) console.log("  " + x); }
const fs = await import("node:fs"); fs.mkdirSync(new URL("../tmp/", import.meta.url), { recursive: true }); fs.writeFileSync(new URL("../tmp/seo-audit.json", import.meta.url), JSON.stringify(rows, null, 1)); console.log("\nFull results: tmp/seo-audit.json");
// JSON-LD types per page kind (first example)
const tk = {}; for (const r of rows) tk[kind(r.path)] ??= r.types; console.log("\n## JSON-LD by kind"); for (const [k, v] of Object.entries(tk)) console.log(`  ${k}: ${v}`);

const bad = Object.keys(issues).filter((k) => /^status|no title|no description|no canonical|noindex in sitemap|duplicate title/.test(k));
if (bad.length) { console.log(`\nProblems that need fixing: ${bad.join(", ")}`); process.exitCode = 1; } else console.log("\nNo blocking problems.");
