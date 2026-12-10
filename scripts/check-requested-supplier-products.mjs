import assert from 'node:assert/strict';
import {readFile,stat} from 'node:fs/promises';
import sharp from 'sharp';
const capture=JSON.parse(await readFile('prisma/requested-supplier-products.json','utf8'));
assert.equal(capture.errors.length,0);
assert.equal(capture.products.length,capture.total);
assert.equal(new Set(capture.products.map(p=>p.externalSku)).size,capture.total);
const files=new Set();let bytes=0;
for(const p of capture.products){
 assert.ok(['TRUCKLOAD','PALLET'].includes(p.lotSize));assert.ok(p.sourceDescription.length>20);
 assert.ok(p.sourceDescriptionHtml);assert.ok(p.metadata.title);assert.ok(p.metadata.description);
 assert.ok(Array.isArray(p.tags)&&Array.isArray(p.variants)&&Array.isArray(p.metadata.jsonLd));
 assert.equal(p.imageSources.length,p.photoUrls.length,p.externalSku);
 assert.ok(p.images.length>0);
 for(const image of p.imageSources){assert.ok(image.sourceUrl.startsWith('https://'));assert.ok(p.images.includes(image.src));}
 for(const file of p.images){assert.match(file,/^\/images\/products\/[a-f0-9]{24}\.(jpg|png|webp|avif)$/);files.add(file);}
 assert.ok(!/slide title|write your caption here/i.test(p.sourceDescription),'Theme placeholders must not become product details');
 if(p.metadata.canonical)assert.equal(new URL(p.metadata.canonical).hostname.replace(/^www\./,''),new URL(p.url).hostname.replace(/^www\./,''));
}
for(const file of files){const info=await stat('public'+file);assert.ok(info.size>0);const meta=await sharp('public'+file).metadata();assert.ok(meta.width>=100&&meta.height>=100);bytes+=info.size;}
const clothing=capture.products.find(p=>p.externalSku==='TLL-TL-TGTMCL9');
assert.equal(capture.products.find(p=>p.externalSku==='TLL-TL-AMZBK2').units,0,'A 53-foot trailer is not a 53-item load');
assert.equal(clothing.palletCount,24);assert.equal(clothing.units,24000);assert.equal(clothing.images.length,7);
const bedding=capture.products.find(p=>p.externalSku==='TLL-TL-PLZ2PL1');assert.equal(bedding.units,0,'7-foot pallet height is not an item count');assert.equal(bedding.palletCount,2);assert.equal(bedding.sourcePriceCents,450000);
const jeans=capture.products.find(p=>p.supplier==='TruckloadDeals'&&p.lotSize==='PALLET');assert.equal(jeans.units,500);assert.equal(jeans.palletCount,1);
console.log(JSON.stringify({products:capture.total,truckloads:capture.truckloads,palletLots:capture.pallets,metadataCaptured:capture.products.length,productsWithPublishedTags:capture.products.filter(p=>p.tags.length).length,uniqueLocalImages:files.size,imageReferences:capture.imageReferences,imageBytes:bytes,captureErrors:0}));
