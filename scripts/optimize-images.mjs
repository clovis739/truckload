/**
 * Makes small WebP copies of every site image so pages load fast without an image CDN.
 *
 *   public/images/products/abc.jpg  →  public/images/_opt/240/products/abc.webp (thumbnails)
 *                                       public/images/_opt/480/products/abc.webp
 *                                       public/images/_opt/960/products/abc.webp
 *                                       public/images/_opt/1600/products/abc.webp
 *
 * Images are never enlarged (a 700px photo's "960" and "1600" copies stay 700px wide). Incremental: a copy is
 * only rebuilt when it's missing or older than its original, so re-running is quick. Runs before every build
 * (npm "prebuild"), so new images in public/images are always covered. The site picks the copies in
 * src/lib/mediaUrls.ts (OPT_WIDTHS there must match WIDTHS here).
 *
 *   npm run images:optimize            build missing copies
 *   npm run images:optimize -- --check report what would be built, change nothing
 */
import sharp from "sharp";
import { mkdir, readdir, stat } from "node:fs/promises";
import path from "node:path";
import os from "node:os";

const ROOT = path.resolve(import.meta.dirname, "..");
const SRC = path.join(ROOT, "public", "images");
const OUT = path.join(SRC, "_opt");
const WIDTHS = [240, 480, 960, 1600];
const QUALITY = 72;
const check = process.argv.includes("--check");

const files = [];
async function walk(dir) {
  for (const e of await readdir(dir, { withFileTypes: true })) {
    const f = path.join(dir, e.name);
    if (e.isDirectory()) {
      if (f !== OUT) await walk(f);
    } else if (/\.(jpe?g|png|webp)$/i.test(e.name)) files.push(f);
  }
}
await walk(SRC);

const mtime = async (f) => (await stat(f).catch(() => null))?.mtimeMs ?? 0;
const jobs = [];
for (const f of files) {
  const rel = path.relative(SRC, f).replace(/\.(jpe?g|png|webp)$/i, ".webp");
  const srcTime = await mtime(f);
  const todo = [];
  for (const w of WIDTHS) {
    const out = path.join(OUT, String(w), rel);
    if ((await mtime(out)) < srcTime) todo.push({ w, out });
  }
  if (todo.length) jobs.push({ f, todo });
}

console.log(`${files.length} images, ${jobs.length} need copies${check ? " (check only)" : ""}.`);
if (check || !jobs.length) process.exit(0);

sharp.cache(false);
let done = 0, inBytes = 0, outBytes = 0;
const failures = [];
const workers = Math.max(2, Math.min(6, os.cpus().length - 1));
await Promise.all(Array.from({ length: workers }, async () => {
  while (jobs.length) {
    const { f, todo } = jobs.shift();
    try {
      inBytes += (await stat(f)).size;
      for (const { w, out } of todo) {
        await mkdir(path.dirname(out), { recursive: true });
        const info = await sharp(f, { failOn: "none" })
          .rotate()
          .resize({ width: w, withoutEnlargement: true })
          .webp({ quality: QUALITY, effort: 4 })
          .toFile(out);
        outBytes += info.size;
      }
    } catch (e) {
      failures.push(`${path.relative(ROOT, f)}: ${e.message}`);
    }
    if (++done % 250 === 0) console.log(`  ${done} done…`);
  }
}));
const mb = (b) => (b / 1048576).toFixed(1);
console.log(`Made copies for ${done - failures.length} images: originals ${mb(inBytes)} MB → all copies ${mb(outBytes)} MB.`);
if (failures.length) {
  console.error(`${failures.length} failed (those pages keep the original file):\n  ${failures.slice(0, 10).join("\n  ")}`);
  process.exitCode = 1;
}
