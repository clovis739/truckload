import assert from 'node:assert/strict';
import { readFileSync, statSync, existsSync } from 'node:fs';
import { resolve, sep } from 'node:path';
import sharp from 'sharp';

async function main() {
  const catalog = JSON.parse(readFileSync('prisma/owned-catalog.json', 'utf8')) as { products: { slug: string; sku: string; title: string; images: string[] }[] };
  assert.ok(catalog.products.length > 0);
  assert.equal(new Set(catalog.products.map(product => product.slug)).size, catalog.products.length);
  assert.equal(new Set(catalog.products.map(product => product.sku)).size, catalog.products.length);
  const images = new Set<string>();
  let references = 0;
  for (const product of catalog.products) {
    assert.ok(product.title && !product.slug.startsWith('jax-'));
    for (const src of product.images) {
      assert.ok(src.startsWith('/images/') && !src.includes('..'), `Same-domain image required: ${product.slug}`);
      const file = resolve(`public${src}`);
      assert.ok(file.startsWith(resolve('public') + sep));
      assert.ok(existsSync(file), `Missing image: ${src}`);
      references++; images.add(file);
    }
  }
  for (const file of images) {
    const metadata = await sharp(file).metadata();
    assert.ok(metadata.width && metadata.height, `Invalid image: ${file}`);
  }
  const bytes = [...images].reduce((sum, file) => sum + statSync(file).size, 0);
  console.log(JSON.stringify({ products: catalog.products.length, imageReferences: references, uniqueVerifiedImages: images.size, imageBytes: bytes, supplierHostedImages: 0 }));
}
main().catch(error => { console.error(error.message); process.exitCode = 1; });
