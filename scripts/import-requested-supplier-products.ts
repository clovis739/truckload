/** Add missing offers and refresh captured details; preserve every existing price and stock value. */
import {db} from '../src/lib/db';
import {Prisma} from '@prisma/client';
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync,mkdirSync,existsSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {adjustedCatalogPrice} from '../src/lib/catalog-price-adjustment';
import {displayImage,OPT_WIDTHS} from '../src/lib/mediaUrls';
const read=(path:string)=>JSON.parse(readFileSync(path,'utf8'));
const hash=(value:string)=>createHash('sha256').update(value).digest('hex').slice(0,8);
const urlKey=(value:string|null)=>{if(!value)return '';const u=new URL(value);return u.hostname.replace(/^www\./,'')+u.pathname.replace(/\/$/,'');};
function description(p:any,priceCents:number,intro=''){
  // Keep exact supplier prices in the source archive; storefront prose uses the owner's selling price.
  const body=p.sourceDescription.replace(/(?:^|\n)PRICE:\s*\$[\d,.]+/gi,'').replace(/\n{3,}/g,'\n\n').trim();
  const specs=Object.entries(p.specifications).filter(([key])=>!/price|retail/i.test(key)).map(([key,value])=>`${key}: ${value}`);
  const lot=p.lotSize==='PALLET'?'Pallet lot':'Truckload';
  return [intro,body,'Load specifications',...specs,p.tags.length?'Tags\n'+p.tags.join(' · '):'',p.lotSize==='PALLET'&&p.minimumOrder?`One purchase is the published minimum order: ${p.minimumOrder}.`:'',priceCents>0?`${lot} merchandise price: $${(priceCents/100).toFixed(2)} USD. Freight is confirmed separately.`:'Contact us for the complete lot price and configuration.',p.delivery,...p.documents.map((d:any)=>`Supporting document: ${d.src}`),'Confirm the current allocation, condition, quantities and freight before payment.'].filter(Boolean).join('\n\n');
}
async function main(){
  const capture=read('prisma/requested-supplier-products.json');assert.equal(capture.errors.length,0,'Capture errors must be resolved before import');
  assert.equal(capture.products.length,capture.total);assert.equal(new Set(capture.products.map((p:any)=>p.externalSku)).size,capture.total);
  const selection=read('prisma/catalog-selection.json'),pricing=read('prisma/truckload-selling-prices.json');
  const copy=existsSync('prisma/truckload-marketing-copy.json')?read('prisma/truckload-marketing-copy.json').products:[];
  const before=await db.lot.findMany({orderBy:{id:'asc'}}),bySku=new Map(before.map(p=>[p.externalSku,p])),byUrl=new Map(before.filter(p=>p.externalUrl).map(p=>[urlKey(p.externalUrl),p]));
  const categories=new Map((await db.category.findMany({select:{id:true,slug:true}})).map(p=>[p.slug,p.id]));
  const seller=await db.seller.findFirstOrThrow({where:{user:{role:'ADMIN'}},orderBy:{createdAt:'asc'},select:{id:true}});
  const occupied=new Set(before.map(p=>p.slug));const additions:any[]=[],updates:any[]=[],matched:any[]=[];
  for(const p of capture.products){
    assert.ok(['PALLET','TRUCKLOAD'].includes(p.lotSize));assert.ok(p.sourceDescription.trim());assert.ok(p.images.length);
    for(const image of p.images){assert.ok(image.startsWith('/images/products/')&&!image.includes('..'));assert.ok(existsSync('public'+image));for(const width of OPT_WIDTHS)assert.ok(existsSync('public'+displayImage(image,width)),`Missing optimized photo ${image}`);}
    const old=bySku.get(p.externalSku)||byUrl.get(urlKey(p.url));
    if(old){
      assert.ok(selection.externalSkus.includes(old.externalSku),'Do not silently reactivate archived inventory');
      const lead=copy.find((c:any)=>c.externalSku===old.externalSku)?.intro;
      const intro=lead&&old.description.startsWith(lead)?lead:'';
      const images=[...new Set([...old.images.split('\n').filter(Boolean),...p.images])].join('\n');
      const patch={description:description(p,old.priceCents,intro),images,palletCount:old.palletCount||p.palletCount,units:old.units||p.units,sourceCondition:p.conditionText,sourceDelivery:p.delivery};
      const changed=Object.entries(patch).some(([key,value])=>(old as any)[key]!==value);
      if(changed)updates.push({id:old.id,source:p,patch});matched.push({source:p,id:old.id,externalSku:old.externalSku});continue;
    }
    assert.equal(p.currency,'USD');const basePriceCents=p.sourcePriceCents||0;
    const priceCents=adjustedCatalogPrice(basePriceCents,pricing.priceAdjustment);
    const status=p.sourceAvailable===false?'SOLD_OUT':priceCents>0?'ACTIVE':'QUOTE_ONLY';
    let slug=p.slug;if(occupied.has(slug))slug+='-'+hash(p.externalSku);assert.ok(!occupied.has(slug));occupied.add(slug);
    const categoryId=categories.get(p.categorySlug);assert.ok(categoryId);
    additions.push({source:p,basePriceCents,data:{sellerId:seller.id,categoryId,slug,sku:`PP-${p.externalSku}`,externalSku:p.externalSku,externalUrl:p.url,title:p.title,description:description(p,priceCents),condition:p.condition,sourceCondition:p.conditionText,sourceDelivery:p.delivery,sourceOriginalPriceCents:basePriceCents||null,priceCents,compareAtPriceCents:0,msrpCents:0,lotSize:p.lotSize,palletCount:p.palletCount,units:p.units,weightLbs:p.weightLbs,shipsFrom:p.shipsFrom,brand:'',images:p.images.join('\n'),status,available:status==='ACTIVE'?1:0,featured:false}});
  }
  const summary={mode:process.argv.includes('--apply')?'apply':'preview',captured:capture.total,existingMatches:matched.length,newProducts:additions.length,newTruckloads:additions.filter(p=>p.data.lotSize==='TRUCKLOAD').length,newPalletLots:additions.filter(p=>p.data.lotSize==='PALLET').length,detailRefreshes:updates.length,checkoutReady:additions.filter(p=>p.data.status==='ACTIVE').length,soldOut:additions.filter(p=>p.data.status==='SOLD_OUT').length,quoteOnly:additions.filter(p=>p.data.status==='QUOTE_ONLY').length,newOwnerPriceAdjustments:additions.filter(p=>p.data.priceCents!==p.basePriceCents).length};
  console.log(JSON.stringify(summary));if(!process.argv.includes('--apply'))return;
  const backup=`tmp/requested-suppliers/backup-${Date.now()}`;mkdirSync(backup,{recursive:true});writeFileSync(`${backup}/products.json`,JSON.stringify(before,null,2));
  const files=['prisma/owned-catalog.json','prisma/fresh-catalog.json','prisma/catalog-selection.json','prisma/truckload-selling-prices.json','src/content/retired-product-paths.json'];
  for(const file of files){assert.ok(existsSync(file));writeFileSync(`${backup}/${file.split('/').at(-1)}`,readFileSync(file));}
  const ordersBefore=await db.orderItem.findMany({orderBy:{id:'asc'}}),reviewsBefore=await db.review.count();
  const created=await db.$transaction(async tx=>{
    const result=additions.length?await tx.lot.createManyAndReturn({data:additions.map(p=>p.data),select:{id:true,externalSku:true,slug:true,status:true}}):[];
    if(updates.length){
      const values=Prisma.join(updates.map(p=>Prisma.sql`(${p.id},${p.patch.description},${p.patch.images},${p.patch.palletCount}::integer,${p.patch.units}::integer,${p.patch.sourceCondition},${p.patch.sourceDelivery})`));
      const count=await tx.$executeRaw(Prisma.sql`UPDATE "Lot" AS lot SET description=v.description,images=v.images,"palletCount"=v.pallets,units=v.units,"sourceCondition"=v.condition,"sourceDelivery"=v.delivery FROM (VALUES ${values}) AS v(id,description,images,pallets,units,condition,delivery) WHERE lot.id=v.id`);assert.equal(count,updates.length);
    }
    return result;
  },{maxWait:20000,timeout:60000});
  const after=await db.lot.findMany({orderBy:{id:'asc'},include:{category:{select:{slug:true}}}});
  for(const old of before){const {category,...saved}=after.find(p=>p.id===old.id)!;const patch=updates.find(p=>p.id===old.id)?.patch||{};assert.deepEqual(saved,{...old,...patch},'Unexpected existing product change');}
  assert.deepEqual(await db.orderItem.findMany({orderBy:{id:'asc'}}),ordersBefore);assert.equal(await db.review.count(),reviewsBefore);
  const selected=[...new Set([...selection.externalSkus,...created.map(p=>p.externalSku)])];
  const selectedRows=after.filter(p=>selected.includes(p.externalSku));assert.equal(selectedRows.length,selected.length);
  for(const file of ['prisma/owned-catalog.json','prisma/fresh-catalog.json']){
    const catalog=read(file);for(const row of selectedRows){
      const existing=catalog.products.find((p:any)=>p.externalSku===row.externalSku);
      const source=capture.products.find((p:any)=>p.externalSku===row.externalSku)||matched.find(p=>p.externalSku===row.externalSku)?.source;
      if(existing){if(source){Object.assign(existing,{description:row.description,images:row.images.split('\n').filter(Boolean),palletCount:row.palletCount,units:row.units,sourceCondition:row.sourceCondition,sourceDelivery:row.sourceDelivery,tags:source.tags,sourceMetadata:source.metadata,sourceVariants:source.variants});}continue;}
      assert.ok(source);const {category,...p}=row;
      catalog.products.push({slug:p.slug,sku:p.sku,externalSku:p.externalSku,externalUrl:p.externalUrl,title:p.title,description:p.description,condition:p.condition,sourceCondition:p.sourceCondition,sourceDelivery:p.sourceDelivery,sourceOriginalPriceCents:p.sourceOriginalPriceCents,priceCents:p.priceCents,compareAtPriceCents:p.compareAtPriceCents,msrpCents:p.msrpCents,units:p.units,palletCount:p.palletCount,weightLbs:p.weightLbs,shipsFrom:p.shipsFrom,available:p.available,status:p.status,featured:p.featured,lotSize:p.lotSize,brand:p.brand,images:p.images.split('\n').filter(Boolean),categorySlug:category.slug,subcategorySlug:null,manifest:[],tags:source.tags,sourceMetadata:source.metadata,sourceVariants:source.variants});
    }assert.equal(catalog.products.length,selected.length);writeFileSync(file,JSON.stringify(catalog,null,2)+'\n');
  }
  selection.externalSkus=selected.sort();selection.expandedAt=new Date().toISOString();selection.reason='Owner-selected truckloads and pallet lots, expanded with the two requested supplier catalogs';writeFileSync('prisma/catalog-selection.json',JSON.stringify(selection,null,2)+'\n');
  for(const p of additions){const row=created.find(r=>r.externalSku===p.data.externalSku)!;pricing.products.push({id:row.id,externalSku:row.externalSku,slug:row.slug,basePriceCents:p.basePriceCents,priceCents:p.data.priceCents,status:row.status,currency:'USD',sourcePriceCents:p.basePriceCents,basis:p.source.pricingCalculation||p.source.priceBasis});}
  pricing.selected=selected.length;pricing.checkoutReady=selectedRows.filter(p=>p.status==='ACTIVE').length;pricing.quoteOnly=selectedRows.filter(p=>p.status==='QUOTE_ONLY').length;writeFileSync('prisma/truckload-selling-prices.json',JSON.stringify(pricing,null,2)+'\n');
  const retired=read('src/content/retired-product-paths.json');for(const row of selectedRows)delete retired[row.slug];writeFileSync('src/content/retired-product-paths.json',JSON.stringify(retired,null,2)+'\n');
  const result={...summary,appliedAt:new Date().toISOString(),totalSelected:selected.length,existingPricesAndStockPreserved:true,ordersUnchanged:true,reviewsUnchanged:true,backup,products:created,refreshed:updates.map(p=>({id:p.id,externalSku:p.source.externalSku}))};
  writeFileSync('docs/REQUESTED-SUPPLIER-IMPORT.json',JSON.stringify(result,null,2)+'\n');console.log(JSON.stringify({...result,products:undefined,refreshed:undefined}));
}
main().catch(error=>{console.error(error.message);process.exitCode=1;}).finally(()=>db.$disconnect());
