import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { buildMerchantFeed } from '../src/lib/merchant-feed';

const snapshot = JSON.parse(readFileSync('prisma/truckload-products.json','utf8'));
const exported = JSON.parse(readFileSync('prisma/owned-catalog.json','utf8'));
const owned = new Map<string, any>(exported.products.map((product: any)=>[product.externalSku,product]));
let active = 0, drafts = 0, images = 0;
const records = snapshot.products.map((product: any) => {
  const saved = owned.get(product.externalSku);
  assert.ok(saved, `Imported product is missing: ${product.externalSku}`);
  assert.equal(saved.lotSize,'TRUCKLOAD'); assert.equal(saved.shipsFrom,product.shipsFrom);
  assert.equal(saved.priceCents,product.priceCents); assert.equal(saved.status,product.status);
  assert.equal(saved.description,product.description); assert.equal(saved.sourceDelivery,product.delivery);
  assert.ok(product.description.length >= 300);
  for (const value of Object.values(product.specifications)) assert.ok(saved.description.includes(value as string));
  assert.deepEqual(saved.images,product.images); images += product.images.length;
  if (product.supplier === 'Orotex') {
    assert.equal(saved.status,'DRAFT'); assert.equal(saved.priceCents,0);
    assert.ok(/EXW|Ex Works/.test(saved.sourceDelivery)); drafts++;
  } else {
    assert.ok(saved.priceCents>0); assert.equal(saved.status,'ACTIVE');
    assert.ok(product.specifications['FOB Location'] || product.specifications['Shipping origin']); active++;
  }
  return {...saved,images:saved.images.join('\n'),externalUrl:product.url};
});
const feed = buildMerchantFeed(records,'https://primesourceliquidators.com');
assert.equal(feed.listed,active,'Every active new truckload has a valid same-domain image in the feed');
assert.equal(feed.skipped,0);
assert.ok(feed.body.includes('https://primesourceliquidators.com/images/products/'));
for (const p of snapshot.products.filter((p: any)=>p.status==='DRAFT')) assert.ok(!feed.body.includes(`/lots/${p.slug}`));
console.log(`Truckload import checks passed: ${snapshot.total} complete records, ${active} active, ${drafts} quote-only drafts, ${images} local image references; source specifications/origins preserved and feed URLs use our domain.`);
