import assert from 'node:assert/strict';
import { readFile, stat } from 'node:fs/promises';
import sharp from 'sharp';

const catalog=JSON.parse(await readFile('prisma/six-source-truckloads.json','utf8'));
assert.equal(catalog.sources.length,6,'All six requested sources must be represented');
assert.equal(catalog.total,catalog.products.length);
assert.equal(new Set(catalog.products.map(p=>p.externalSku)).size,catalog.total,'Supplier identifiers must be unique');
assert.equal(new Set(catalog.products.map(p=>p.slug)).size,catalog.total,'Product URLs must be unique');
for(const source of catalog.sources){
  const rows=catalog.products.filter(p=>p.supplier===source.supplier);
  assert.equal(source.captured,rows.length,source.supplier);
  if(source.expected)assert.equal(source.expected,source.discovered,'All pagination must be captured');
  assert.equal(source.discovered,source.captured+(source.excluded||0),'Discovered offers must be captured or explicitly excluded');
}
const files=new Set();let references=0;
for(const p of catalog.products){
  assert.equal(p.status,'DRAFT');assert.equal(p.available,0);
  assert.equal(p.lotSize,'TRUCKLOAD');
  assert.ok(p.sourceDescription.trim(),`No source description: ${p.externalSku}`);
  assert.ok(p.description.includes(p.sourceDescription),`Source narrative omitted: ${p.externalSku}`);
  for(const value of Object.values(p.specifications))assert.ok(p.description.includes(String(value)),`Specification omitted: ${p.externalSku}`);
  if(p.priceCents>0){assert.equal(p.currency,'USD');assert.equal(p.priceBasis,'full truckload');assert.equal(p.priceCents,p.sourcePriceCents);}
  else assert.ok(p.missing.some(label=>/price/i.test(label)),`Unpriced record must explain why: ${p.externalSku}`);
  assert.equal(p.images.length,new Set(p.images).size);
  assert.equal(p.imageSources.length,p.photoUrls.length,`Incomplete gallery: ${p.externalSku}`);
  assert.ok(p.images.length,`No local product photograph: ${p.externalSku}`);
  for(const src of p.images){assert.match(src,/^\/images\/products\/[a-f0-9]{24}\.(jpg|png|webp|avif)$/);files.add(`public${src}`);references++;}
}
let imageBytes=0;
for(const file of files){const info=await sharp(file).metadata();assert.ok(info.width&&info.height);imageBytes+=(await stat(file)).size;}
for(const d of catalog.documents){
  if(d.excluded)continue;
  assert.ok(d.src&&d.bytes,`Missing manifest: ${d.sourceUrl}`);
  assert.equal((await stat(`public${d.src}`)).size,d.bytes);
  if(d.src.endsWith('.xlsx'))assert.equal((await readFile(`public${d.src}`)).subarray(0,2).toString(),'PK');
}
assert.equal(catalog.errors.length,0,'All capture/download errors must be resolved');
console.log(JSON.stringify({products:catalog.total,sources:6,uniqueImages:files.size,imageReferences:references,imageBytes,downloadedDocuments:catalog.documents.filter(d=>d.bytes).length,excludedDocuments:catalog.documents.filter(d=>d.excluded).length,pricing:'USD whole-load only; other price bases retained in descriptions',status:'All draft, no public inventory changes'}));
