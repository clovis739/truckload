/**
 * Tells Bing (and Copilot, ChatGPT search, DuckDuckGo and Yandex, which share IndexNow) about every page in the
 * live sitemap, so new and changed lots are picked up within minutes instead of at the next crawl.
 *
 *   npm run seo:indexnow                      submit every sitemap URL of APP_URL
 *   npm run seo:indexnow -- --dry             list what would be sent
 *   npm run seo:indexnow -- /lots/x /lots/y   submit only these paths
 *
 * Run it after a deploy, or after adding or editing lots. The key is the file public/<key>.txt (32 hex
 * characters); it must be live at https://<your domain>/<key>.txt before submitting.
 */
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";

const ROOT = path.resolve(import.meta.dirname, "..");
const keyFile = readdirSync(path.join(ROOT, "public")).find((f) => /^[a-f0-9]{32}\.txt$/.test(f));
if (!keyFile) throw new Error("No IndexNow key file (public/<32 hex characters>.txt) found.");
const key = readFileSync(path.join(ROOT, "public", keyFile), "utf8").trim();
const base = (process.env.APP_URL || "").trim().replace(/\/+$/, "");
if (!/^https:\/\//.test(base) || /localhost|127\.0\.0\.1/.test(base)) throw new Error("Set APP_URL to the live https:// address of the site.");
const host = new URL(base).host;
const args = process.argv.slice(2);
const dry = args.includes("--dry");
const paths = args.filter((a) => a.startsWith("/"));

let urls;
if (paths.length) urls = paths.map((p) => base + p);
else {
  const res = await fetch(`${base}/sitemap.xml`);
  if (!res.ok) throw new Error(`Could not read ${base}/sitemap.xml (${res.status}).`);
  urls = [...(await res.text()).matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1].replace(/&amp;/g, "&"));
}
urls = [...new Set(urls)].filter((u) => new URL(u).host === host);
console.log(`${urls.length} URLs for ${host}${dry ? " (dry run)" : ""}`);
if (dry) { console.log(urls.slice(0, 20).join("\n")); process.exit(0); }

const keyCheck = await fetch(`${base}/${key}.txt`);
if (!keyCheck.ok || (await keyCheck.text()).trim() !== key) throw new Error(`${base}/${key}.txt is not live yet: deploy first.`);

// IndexNow takes up to 10,000 URLs per request.
for (let i = 0; i < urls.length; i += 10000) {
  const urlList = urls.slice(i, i + 10000);
  const res = await fetch("https://api.indexnow.org/indexnow", {
    method: "POST",
    headers: { "Content-Type": "application/json; charset=utf-8" },
    body: JSON.stringify({ host, key, keyLocation: `${base}/${key}.txt`, urlList }),
  });
  // 200 = accepted, 202 = accepted (key check pending). 403 = key not valid, 422 = URLs don't match the host.
  console.log(`Sent ${urlList.length}: HTTP ${res.status} ${res.status === 200 || res.status === 202 ? "accepted" : await res.text()}`);
  if (res.status >= 400) process.exitCode = 1;
}
