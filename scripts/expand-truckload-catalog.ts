/** Add newly captured truckloads and missing gallery photos; preserve all existing prices and content. */
import {db} from '../src/lib/db';
import {readFileSync,writeFileSync,mkdirSync,existsSync} from 'node:fs';
import {createHash} from 'node:crypto';
import assert from 'node:assert/strict';
import {adjustedCatalogPrice} from '../src/lib/catalog-price-adjustment';
import {displayImage,OPT_WIDTHS} from '../src/lib/mediaUrls';

const read=(file:string)=>JSON.parse(readFileSync(file,'utf8'));
const urlKey=(value:string|null)=>{if(!value)return '';const u=new URL(value);return u.hostname.replace(/^www\./,'')+u.pathname.replace(/\/$/,'');};
async function main(){
  const capture=read('prisma/six-source-truckloads.json');assert.equal(capture.errors.length,0);assert.equal(capture.products.length,capture.total);assert.equal(new Set(capture.products.map((p:any)=>p.externalSku)).size,capture.total);
  const selection=read('prisma/catalog-selection.json');const pricing=read('prisma/truckload-selling-prices.json');
  const before=await db.lot.findMany({orderBy:{id:'asc'}});const skuMap=new Map(before.map(p=>[p.externalSku,p]));const urls=new Set(before.map(p=>urlKey(p.externalUrl)).filter(Boolean));
  const pending=capture.products.filter((p:any)=>!skuMap.has(p.externalSku)&&!urls.has(urlKey(p.url)));
  const categories=new Map((await db.category.findMany({select:{id:true,slug:true}})).map(c=>[c.slug,c.id]));
  const seller=await db.seller.findFirst({where:{user:{role:'ADMIN'}},orderBy:{createdAt:'asc'},select:{id:true}});assert.ok(seller);
  const occupied=new Set(before.map(p=>p.slug));
  const prepared=pending.map((p:any)=>{
    assert.equal(p.lotSize,'TRUCKLOAD');assert.ok(p.sourceDescription);assert.ok(p.images.length);
    for(const image of p.images){assert.match(image,/^\/images\/products\/[a-f0-9]{24}\.(jpg|png|webp|avif)$/);assert.ok(existsSync(`public${image}`));for(const w of OPT_WIDTHS)assert.ok(existsSync(`public${displayImage(image,w)}`));}
    let basePriceCents=0;
    if(p.priceBasis==='full truckload'&&p.sourcePriceCents>0){if(p.currency==='USD')basePriceCents=p.sourcePriceCents;else if(p.currency==='EUR'){assert.equal(pricing.exchangeRate.base,'EUR');assert.equal(pricing.exchangeRate.quote,'USD');basePriceCents=Math.round(p.sourcePriceCents*pricing.exchangeRate.rate);}}
    const priceCents=adjustedCatalogPrice(basePriceCents,pricing.priceAdjustment);assert.ok(Number.isSafeInteger(priceCents)&&priceCents>=0);
    const status=p.sourceAvailable===false?'SOLD_OUT':priceCents>0?'ACTIVE':'QUOTE_ONLY';
    let slug=p.slug;if(occupied.has(slug))slug+=`-${createHash('sha256').update(p.externalSku).digest('hex').slice(0,8)}`;assert.ok(!occupied.has(slug));occupied.add(slug);
    const description=[p.sourceDescription,'Published load specifications',...Object.entries(p.specifications).map(([k,v])=>`${k}: ${v}`),'Pricing',priceCents>0?`Truckload merchandise price: $${(priceCents/100).toFixed(2)} USD.`:'Contact us for a full-truckload quote. Per-item and per-pallet figures are not a complete-load price.','Delivery',p.delivery,'Confirm current allocation, availability, condition and freight before payment.'].join('\n\n');
    const categoryId=categories.get(p.categorySlug);assert.ok(categoryId);
    return {source:p,basePriceCents,data:{sellerId:seller.id,categoryId,slug,sku:`PP-${p.externalSku}`,externalSku:p.externalSku,externalUrl:p.url,title:p.title,description,condition:p.condition,sourceCondition:p.conditionText,sourceDelivery:p.delivery,sourceOriginalPriceCents:null,priceCents,compareAtPriceCents:0,msrpCents:0,lotSize:'TRUCKLOAD',palletCount:p.palletCount,units:p.units,weightLbs:p.weightLbs,shipsFrom:p.shipsFrom,brand:p.brand,images:p.images.join('\n'),status,available:status==='ACTIVE'?1:0,featured:false}};
  });
  const galleryUpdates=capture.products.flatMap((p:any)=>{
    const old=skuMap.get(p.externalSku);if(!old||old.source==='ARCHIVED_ORDER_HISTORY')return [];
    const images=[...new Set([...old.images.split('\n').filter(Boolean),...p.images])];
    for(const image of images)assert.ok(existsSync(`public${image}`));
    return images.join('\n')!==old.images?[{id:old.id,images:images.join('\n'),added:images.length-old.images.split('\n').filter(Boolean).length}]:[];
  });
  const summary={mode:process.argv.includes('--apply')?'apply':'preview',existingSelection:selection.externalSkus.length,additions:prepared.length,checkoutReady:prepared.filter((p:any)=>p.data.status==='ACTIVE').length,quoteOnly:prepared.filter((p:any)=>p.data.status==='QUOTE_ONLY').length,galleriesEnriched:galleryUpdates.length,extraExistingPhotos:galleryUpdates.reduce((s:any,p:any)=>s+p.added,0),newPriceAdjustments:prepared.filter((p:any)=>p.data.priceCents!==p.basePriceCents).length};
  console.log(JSON.stringify(summary));if(!process.argv.includes('--apply'))return;
  const backup=`tmp/catalog-expansion/backup-${Date.now()}`;mkdirSync(backup,{recursive:true});writeFileSync(`${backup}/products.json`,JSON.stringify(before,null,2));
  for(const file of ['prisma/owned-catalog.json','prisma/fresh-catalog.json','prisma/catalog-selection.json','prisma/truckload-selling-prices.json','src/content/retired-product-paths.json'])writeFileSync(`${backup}/${file.split('/').at(-1)}`,readFileSync(file));
  const reviewsBefore=await db.review.count();const ordersBefore=await db.orderItem.findMany({orderBy:{id:'asc'}});
  const created=await db.$transaction(async tx=>{
    const rows=prepared.length?await tx.lot.createManyAndReturn({data:prepared.map((p:any)=>p.data),select:{id:true,externalSku:true,slug:true,status:true}}):[];
    for(const gallery of galleryUpdates)await tx.lot.update({where:{id:gallery.id},data:{images:gallery.images}});
    return rows;
  },{maxWait:20000,timeout:60000});
  const after=await db.lot.findMany({orderBy:{id:'asc'},include:{category:{select:{slug:true}}}});
  for(const old of before){const row=after.find(p=>p.id===old.id)!;const {category,...saved}=row;const image=galleryUpdates.find((p:any)=>p.id===old.id)?.images||old.images;assert.equal(JSON.stringify(saved),JSON.stringify({...old,images:image}),'Existing product data or price changed');}
  assert.equal(await db.review.count(),reviewsBefore,'Supplier feedback must not become store customer reviews');assert.equal(JSON.stringify(await db.orderItem.findMany({orderBy:{id:'asc'}})),JSON.stringify(ordersBefore));
  const activeSkus=[...new Set([...selection.externalSkus,...prepared.map((p:any)=>p.data.externalSku)])] as string[];
  const selectedRows=after.filter(p=>p.externalSku&&activeSkus.includes(p.externalSku));assert.equal(selectedRows.length,activeSkus.length);
  for(const file of ['prisma/owned-catalog.json','prisma/fresh-catalog.json']){
    const catalog=read(file);const present=new Set(catalog.products.map((p:any)=>p.externalSku));
    for(const p of catalog.products){const row=selectedRows.find(r=>r.externalSku===p.externalSku);if(row)p.images=row.images.split('\n').filter(Boolean);}
    for(const p of selectedRows)if(!present.has(p.externalSku))catalog.products.push({slug:p.slug,sku:p.sku,externalSku:p.externalSku,externalUrl:p.externalUrl,title:p.title,description:p.description,condition:p.condition,sourceCondition:p.sourceCondition,sourceDelivery:p.sourceDelivery,sourceOriginalPriceCents:p.sourceOriginalPriceCents,priceCents:p.priceCents,compareAtPriceCents:p.compareAtPriceCents,msrpCents:p.msrpCents,units:p.units,palletCount:p.palletCount,weightLbs:p.weightLbs,shipsFrom:p.shipsFrom,available:p.available,status:p.status,featured:p.featured,lotSize:p.lotSize,brand:p.brand,images:p.images.split('\n').filter(Boolean),categorySlug:p.category.slug,subcategorySlug:null,manifest:[]});
    assert.equal(catalog.products.length,activeSkus.length);writeFileSync(file,JSON.stringify(catalog,null,2)+'\n');
  }
  selection.externalSkus=activeSkus.sort();selection.reason='Owner-selected truckloads, expanded at owner request with additional current supplier offers';selection.expandedAt=new Date().toISOString();writeFileSync('prisma/catalog-selection.json',JSON.stringify(selection,null,2)+'\n');
  for(const p of prepared){const row=created.find(r=>r.externalSku===p.data.externalSku)!;pricing.products.push({id:row.id,externalSku:row.externalSku,slug:row.slug,basePriceCents:p.basePriceCents,priceCents:p.data.priceCents,status:row.status,basis:'Published full-load price; owner adjustment applies only to base USD prices below $6,000',currency:p.source.currency,sourcePriceCents:p.source.sourcePriceCents});}
  pricing.selected=activeSkus.length;pricing.checkoutReady=selectedRows.filter(p=>p.status==='ACTIVE').length;pricing.quoteOnly=selectedRows.filter(p=>p.status==='QUOTE_ONLY').length;writeFileSync('prisma/truckload-selling-prices.json',JSON.stringify(pricing,null,2)+'\n');
  const retired=read('src/content/retired-product-paths.json');for(const p of selectedRows)delete retired[p.slug];writeFileSync('src/content/retired-product-paths.json',JSON.stringify(retired,null,2)+'\n');
  const result={...summary,added:created.length,totalSelected:activeSkus.length,existingPricesPreserved:true,customerReviewCountUnchanged:true,appliedAt:new Date().toISOString(),backup,products:created};writeFileSync('docs/CATALOG-EXPANSION-RESULT.json',JSON.stringify(result,null,2)+'\n');console.log(JSON.stringify(result));
}
main().catch(e=>{console.error(e.message||'Expansion failed');process.exitCode=1;}).finally(()=>db.$disconnect());
