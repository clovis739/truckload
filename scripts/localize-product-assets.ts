import { db } from '../src/lib/db';
import { isJaxInventory } from '../src/lib/jax-inventory';
import { cleanProductPhotos } from '../src/lib/product-photos';
import { createHash } from 'node:crypto';
import { existsSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';

const apply = process.argv.includes('--apply');
const root = process.cwd();
const read = (file: string) => JSON.parse(readFileSync(file, 'utf8'));
const legacyIds = new Set<string>(existsSync('prisma/jax-attribution-backup.json') ? read('prisma/jax-attribution-backup.json').map((row: { id: string }) => row.id) : []);
const changes = new Map<string, string>();

function diskFile(src: string) {
  const relative = src.startsWith('/media/lots/') ? `uploads/lots/${src.slice('/media/lots/'.length)}` : `public${src}`;
  const resolved = path.resolve(root, relative);
  const allowed = path.resolve(root, src.startsWith('/media/lots/') ? 'uploads/lots' : 'public') + path.sep;
  if (!src.startsWith('/') || !resolved.startsWith(allowed) || src.includes('..')) throw Error('Unsafe local image path');
  return resolved;
}

async function localImage(src: string) {
  if (changes.has(src)) return changes.get(src)!;
  if (src.startsWith('/images/')) {
    if (!existsSync(diskFile(src))) throw Error(`Missing local image: ${src}`);
    return src;
  }
  let data: Buffer;
  if (src.startsWith('/media/lots/')) data = readFileSync(diskFile(src));
  else {
    const url = new URL(src);
    if (url.protocol !== 'https:' || url.username || url.password) throw Error('Only public HTTPS image URLs can be imported');
    const response = await fetch(url, { signal: AbortSignal.timeout(30000) });
    if (!response.ok || !response.headers.get('content-type')?.startsWith('image/')) throw Error(`Image download failed (${response.status})`);
    if (Number(response.headers.get('content-length')) > 25 * 1024 * 1024) throw Error('Image exceeds 25MB');
    data = Buffer.from(await response.arrayBuffer());
  }
  if (data.length > 25 * 1024 * 1024) throw Error('Image exceeds 25MB');
  const metadata = await sharp(data).metadata();
  const ext = ({ jpeg: 'jpg', png: 'png', webp: 'webp', avif: 'avif', gif: 'gif' } as Record<string, string>)[metadata.format || ''];
  if (!ext || !metadata.width || !metadata.height) throw Error('Unsupported or invalid image');
  // Keep the original bytes; ownership changes without changing the product photograph.
  const srcLocal = `/images/products/${createHash('sha256').update(data).digest('hex').slice(0, 24)}.${ext}`;
  writeFileSync(diskFile(srcLocal), data);
  changes.set(src, srcLocal);
  return srcLocal;
}

async function main() {
  const all = await db.lot.findMany({ include: { category: { select: { slug: true } }, subcategory: { select: { slug: true } }, manifest: { select: { sku: true, name: true, qty: true, unitMsrpCents: true } } } });
  const lots = all.filter(lot => !isJaxInventory(lot, legacyIds));
  const remote = [...new Set(lots.flatMap(lot => cleanProductPhotos(lot.images)).filter(src => !src.startsWith('/images/')))];
  for (const lot of lots) for (const src of cleanProductPhotos(lot.images)) if (src.startsWith('/images/') && !existsSync(diskFile(src))) throw Error(`Missing image for ${lot.slug}`);
  console.log(JSON.stringify({ mode: apply ? 'apply' : 'preview', products: lots.length, assetsToCopy: remote.length, retiredJaxExcluded: all.length - lots.length }));
  if (!apply) return;
  mkdirSync('public/images/products', { recursive: true });
  mkdirSync('tmp', { recursive: true });
  const backup = `tmp/product-localization-${Date.now()}.json`;
  writeFileSync(backup, JSON.stringify({ lots: lots.map(({ id, slug, images }) => ({ id, slug, images })) }, null, 2));
  for (const src of remote) await localImage(src);
  const updates: { id: string; before: string; images: string }[] = [];
  for (const lot of lots) {
    const images = cleanProductPhotos(lot.images).map(src => changes.get(src) || src).join('\n');
    if (images !== lot.images) updates.push({ id: lot.id, before: lot.images, images });
    lot.images = images;
  }
  await db.$transaction(async tx => {
    for (const row of updates) {
      const result = await tx.lot.updateMany({ where: { id: row.id, images: row.before }, data: { images: row.images } });
      if (result.count !== 1) throw Error('Product changed during localization; retry after reviewing the backup');
    }
  });
  const overrides = read('src/content/product-photo-overrides.json');
  for (const [from, to] of changes) overrides[from] = to;
  writeFileSync('src/content/product-photo-overrides.json', JSON.stringify(overrides, null, 2) + '\n');
  const categories = await db.category.findMany({ select: { name: true, slug: true, blurb: true, hue: true, group: true, position: true, image: true, hidden: true, id: true } });
  const categorySlugs = new Map(categories.map(category => [category.id, category.slug]));
  const subcategories = await db.subcategory.findMany({ select: { name: true, slug: true, position: true, categoryId: true } });
  const products = lots.map(({ id, sellerId, categoryId, subcategoryId, createdAt, views, category, subcategory, images, ...product }) => ({
    ...product, images: images.split('\n').filter(Boolean), categorySlug: category.slug, subcategorySlug: subcategory?.slug || null,
  }));
  const catalog = { version: 1, categories: categories.map(({ id, ...category }) => category), subcategories: subcategories.map(({ categoryId, ...sub }) => ({ ...sub, categorySlug: categorySlugs.get(categoryId) })), products };
  writeFileSync('prisma/owned-catalog.json', JSON.stringify(catalog, null, 2) + '\n');
  if (existsSync('prisma/fresh-catalog.json')) writeFileSync(`${backup}.catalog`, readFileSync('prisma/fresh-catalog.json'));
  writeFileSync('prisma/fresh-catalog.json', JSON.stringify(catalog, null, 2) + '\n');
  const verified = await db.lot.findMany({ where: { id: { in: lots.map(lot => lot.id) } }, select: { slug: true, images: true } });
  for (const lot of verified) for (const src of lot.images.split('\n').filter(Boolean)) if (!src.startsWith('/images/') || !existsSync(diskFile(src))) throw Error(`Local image verification failed: ${lot.slug}`);
  console.log(JSON.stringify({ verifiedProducts: verified.length, updatedProducts: updates.length, copiedAssets: changes.size, snapshot: 'prisma/owned-catalog.json', backup }));
}
main().catch(error => { console.error(error?.code || error?.message || 'Localization failed'); process.exitCode = 1; }).finally(() => db.$disconnect());
