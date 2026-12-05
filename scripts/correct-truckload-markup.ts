/** Correct the prior blanket markup using its immutable pre-adjustment backup. Preview unless --apply. */
import {db} from '../src/lib/db';
import {Prisma} from '@prisma/client';
import {readFileSync,writeFileSync,mkdirSync,existsSync} from 'node:fs';
import {resolve,sep} from 'node:path';
import assert from 'node:assert/strict';
import {adjustedCatalogPrice} from '../src/lib/catalog-price-adjustment';

const OPERATION='selected-truckloads-add-usd10000-only-under-usd6000-2026-12-05';
const MARKER=`maintenance:${OPERATION}`;
const OLD_MARKER='maintenance:selected-truckloads-add-usd10000-2026-12-05';
const adjustment={amountCents:1_000_000,belowPriceCents:600_000};
const read=(file:string)=>JSON.parse(readFileSync(file,'utf8'));
async function main(){
  const initial=read('docs/PRICE-INCREASE-10000.json');
  const backupRoot=resolve(initial.backup);
  assert.ok(backupRoot.startsWith(resolve('tmp')+sep));
  const base=read(`${backupRoot}/products.json`) as any[];
  const allowed=new Set<string>(read('prisma/catalog-selection.json').externalSkus);assert.equal(allowed.size,171);
  assert.equal(base.length,171);assert.ok(base.every(p=>allowed.has(p.externalSku)));
  const old=await db.siteSetting.findUniqueOrThrow({where:{key:OLD_MARKER}});
  assert.equal(JSON.parse(old.value).operation,initial.operation);
  const marker=await db.siteSetting.findUnique({where:{key:MARKER}});
  const current=await db.lot.findMany({where:{externalSku:{in:[...allowed]}},orderBy:{id:'asc'}});assert.equal(current.length,171);
  const targets=base.filter(p=>p.priceCents>0);
  const changes=targets.map(p=>{
    const row=current.find(c=>c.id===p.id)!;assert.ok(row);
    const priceCents=adjustedCatalogPrice(p.priceCents,adjustment);
    const qualifies=priceCents!==p.priceCents;
    const compareAtPriceCents=p.compareAtPriceCents>0?p.compareAtPriceCents+(qualifies?adjustment.amountCents:0):0;
    // Before first correction every fixed price must match the documented blanket operation.
    assert.equal(row.priceCents,marker?priceCents:p.priceCents+initial.amountCents,`Unexpected price change: ${p.slug}`);
    const description=row.description.replace(/Truckload merchandise price:\s*\$[\d,.]+\s*USD\./,`Truckload merchandise price: $${(priceCents/100).toFixed(2)} USD.`);
    return {id:p.id,externalSku:p.externalSku,slug:p.slug,basePriceCents:p.priceCents,previousPriceCents:row.priceCents,priceCents,compareAtPriceCents,description,qualifies};
  });
  const qualified=changes.filter(p=>p.qualifies);
  const summary={selected:171,pricedProducts:targets.length,increasedOnlyBelow6000:qualified.length,restoredOriginalAtOrAbove6000:targets.length-qualified.length,quoteOnlyUnchanged:base.length-targets.length,alreadyApplied:!!marker};
  console.log(JSON.stringify({mode:process.argv.includes('--apply')?'apply':'preview',...summary,eligibleExamples:qualified.slice(0,4).map(p=>({slug:p.slug,originalUSD:p.basePriceCents/100,newUSD:p.priceCents/100}))}));
  if(!process.argv.includes('--apply'))return;
  let report:any=marker?JSON.parse(marker.value):null;
  if(!marker){
    const backup=`tmp/price-correction-${Date.now()}`;mkdirSync(backup,{recursive:true});writeFileSync(`${backup}/products.json`,JSON.stringify(current,null,2));
    for(const file of ['prisma/owned-catalog.json','prisma/fresh-catalog.json','prisma/truckload-selling-prices.json'])if(existsSync(file))writeFileSync(`${backup}/${file.split('/').at(-1)}`,readFileSync(file));
    const orders=await db.orderItem.findMany({orderBy:{id:'asc'}});writeFileSync(`${backup}/order-items.json`,JSON.stringify(orders,null,2));
    report=await db.$transaction(async tx=>{
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(80421625)`;
      const done=await tx.siteSetting.findUnique({where:{key:MARKER}});if(done)return JSON.parse(done.value);
      const fresh=await tx.lot.findMany({where:{id:{in:changes.map(p=>p.id)}}});
      for(const row of fresh){const before=current.find(p=>p.id===row.id)!;assert.equal(row.priceCents,before.priceCents);assert.equal(row.description,before.description);assert.equal(row.compareAtPriceCents,before.compareAtPriceCents);}
      const values=changes.map(p=>Prisma.sql`(${p.id},${p.priceCents},${p.compareAtPriceCents},${p.description})`);
      const count=await tx.$executeRaw(Prisma.sql`UPDATE "Lot" AS l SET "priceCents"=v.price::integer,"compareAtPriceCents"=v.original::integer,"description"=v.description FROM (VALUES ${Prisma.join(values)}) AS v(id,price,original,description) WHERE l.id=v.id`);assert.equal(count,targets.length);
      const record={operation:OPERATION,appliedAt:new Date().toISOString(),...adjustment,...summary,backup,originalBackup:initial.backup,products:changes.map(({id,externalSku,slug,basePriceCents,previousPriceCents,priceCents,compareAtPriceCents,qualifies})=>({id,externalSku,slug,basePriceCents,previousPriceCents,priceCents,compareAtPriceCents,qualifies}))};
      await tx.siteSetting.create({data:{key:MARKER,value:JSON.stringify(record)}});
      await tx.siteSetting.update({where:{key:OLD_MARKER},data:{value:JSON.stringify({...JSON.parse(old.value),supersededBy:OPERATION})}});
      return record;
    },{maxWait:20000,timeout:60000});
    assert.equal(JSON.stringify(await db.orderItem.findMany({orderBy:{id:'asc'}})),JSON.stringify(orders),'Historical order prices changed');
  }
  const after=await db.lot.findMany({where:{externalSku:{in:[...allowed]}}});
  for(const p of base){const row=after.find(r=>r.id===p.id)!;const prior=current.find(r=>r.id===p.id)!;assert.ok(row);assert.equal(row.priceCents,adjustedCatalogPrice(p.priceCents,adjustment));assert.equal(row.images,prior.images);assert.equal(row.status,prior.status);assert.equal(row.available,prior.available);}
  for(const file of ['prisma/owned-catalog.json','prisma/fresh-catalog.json']){
    const catalog=read(file);assert.equal(catalog.products.length,171);
    for(const p of catalog.products){const row=after.find(r=>r.externalSku===p.externalSku)!;assert.ok(row);p.priceCents=row.priceCents;p.compareAtPriceCents=row.compareAtPriceCents;p.description=row.description;}
    writeFileSync(file,JSON.stringify(catalog,null,2)+'\n');
  }
  const pricing=read('prisma/truckload-selling-prices.json');pricing.priceAdjustment={operation:OPERATION,...adjustment,appliedAt:report.appliedAt};
  for(const p of pricing.products){const change=changes.find(c=>c.externalSku===p.externalSku);if(change){p.basePriceCents=change.basePriceCents;p.priceCents=change.priceCents;}}
  writeFileSync('prisma/truckload-selling-prices.json',JSON.stringify(pricing,null,2)+'\n');
  writeFileSync('docs/PRICE-CORRECTION-UNDER-6000.json',JSON.stringify(report,null,2)+'\n');
  console.log(JSON.stringify({...summary,verified:true,orderHistoryPreserved:true,backup:report.backup}));
}
main().catch(e=>{console.error(e.message||'Price correction failed');process.exitCode=1;}).finally(()=>db.$disconnect());
