/** One-time owner-requested $10,000 increase on existing fixed selling prices. Preview unless --apply. */
import { db } from '../src/lib/db';
import { Prisma } from '@prisma/client';
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import assert from 'node:assert/strict';

const OPERATION='selected-truckloads-add-usd10000-2026-12-05';
const MARKER=`maintenance:${OPERATION}`;
const INCREASE=1_000_000;
const read=(file:string)=>JSON.parse(readFileSync(file,'utf8'));
async function main(){
  const allowed=new Set<string>(read('prisma/catalog-selection.json').externalSkus);
  assert.equal(allowed.size,171);
  const current=await db.lot.findMany({where:{externalSku:{in:[...allowed]}},orderBy:{id:'asc'}});
  assert.equal(current.length,171);
  const already=await db.siteSetting.findUnique({where:{key:MARKER}});
  let applied:any=already?JSON.parse(already.value):null;
  if(applied?.supersededBy)throw Error('This blanket increase was superseded. Use the corrected under-$6,000 pricing policy; do not reapply the blanket increase.');
  const targets=current.filter(p=>p.priceCents>0);
  console.log(JSON.stringify({mode:process.argv.includes('--apply')?'apply':'preview',alreadyApplied:!!already,selected:current.length,pricedProducts:targets.length,quoteOnlyUnchanged:current.length-targets.length,increaseUSD:10000,examples:targets.slice(0,3).map(p=>({slug:p.slug,beforeUSD:p.priceCents/100,afterUSD:(p.priceCents+(already?0:INCREASE))/100}))}));
  if(!process.argv.includes('--apply'))return;
  if(!applied){
    const backup=`tmp/price-increase-${Date.now()}`;mkdirSync(backup,{recursive:true});
    writeFileSync(`${backup}/products.json`,JSON.stringify(current,null,2));
    const files=['prisma/owned-catalog.json','prisma/fresh-catalog.json','prisma/truckload-selling-prices.json'];
    for(const file of files)if(existsSync(file))writeFileSync(`${backup}/${file.split('/').at(-1)}`,readFileSync(file));
    const orderItems=await db.orderItem.findMany({orderBy:{id:'asc'}});
    writeFileSync(`${backup}/order-items.json`,JSON.stringify(orderItems,null,2));
    const changes=targets.map(p=>{
      const priceCents=p.priceCents+INCREASE;
      const compareAtPriceCents=p.compareAtPriceCents>0?p.compareAtPriceCents+INCREASE:0;
      assert.ok(Number.isSafeInteger(priceCents)&&priceCents<=2147483647&&compareAtPriceCents<=2147483647);
      const description=p.description.replace(/Truckload merchandise price:\s*\$[\d,.]+\s*USD\./,`Truckload merchandise price: $${(priceCents/100).toFixed(2)} USD.`);
      return {id:p.id,slug:p.slug,externalSku:p.externalSku,previousPriceCents:p.priceCents,priceCents,compareAtPriceCents,description};
    });
    applied=await db.$transaction(async tx=>{
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(80421625)`;
      const existing=await tx.siteSetting.findUnique({where:{key:MARKER}});
      if(existing)return JSON.parse(existing.value);
      const fresh=await tx.lot.findMany({where:{id:{in:changes.map(p=>p.id)}}});
      assert.equal(fresh.length,changes.length);
      for(const p of fresh){const before=targets.find(x=>x.id===p.id)!;assert.equal(p.priceCents,before.priceCents,'A selling price changed during review');assert.equal(p.description,before.description);assert.equal(p.compareAtPriceCents,before.compareAtPriceCents);}
      const values=changes.map(p=>Prisma.sql`(${p.id},${p.priceCents},${p.compareAtPriceCents},${p.description})`);
      const changed=await tx.$executeRaw(Prisma.sql`UPDATE "Lot" AS l SET "priceCents"=v.price::integer,"compareAtPriceCents"=v.original::integer,"description"=v.description FROM (VALUES ${Prisma.join(values)}) AS v(id,price,original,description) WHERE l.id=v.id`);
      assert.equal(changed,changes.length);
      const record={operation:OPERATION,appliedAt:new Date().toISOString(),amountCents:INCREASE,updated:changes.length,unpricedUnchanged:current.length-changes.length,backup,products:changes.map(({id,slug,externalSku,previousPriceCents,priceCents,compareAtPriceCents})=>({id,slug,externalSku,previousPriceCents,priceCents,compareAtPriceCents}))};
      await tx.siteSetting.create({data:{key:MARKER,value:JSON.stringify(record)}});
      return record;
    },{maxWait:20000,timeout:60000});
    assert.equal(JSON.stringify(await db.orderItem.findMany({orderBy:{id:'asc'}})),JSON.stringify(orderItems),'Historical order prices must not change');
  }
  const after=await db.lot.findMany({where:{externalSku:{in:[...allowed]}}});
  for(const p of applied.products){const saved=after.find(x=>x.id===p.id)!;assert.ok(saved);assert.equal(saved.priceCents,p.previousPriceCents+INCREASE);assert.equal(saved.priceCents,p.priceCents);}
  for(const before of current.filter(p=>p.priceCents===0)){const saved=after.find(p=>p.id===before.id)!;assert.equal(saved.priceCents,0);assert.equal(saved.status,before.status);}
  for(const file of ['prisma/owned-catalog.json','prisma/fresh-catalog.json']){
    const catalog=read(file);assert.equal(catalog.products.length,171);
    for(const p of catalog.products){const row=after.find(r=>r.externalSku===p.externalSku)!;assert.ok(row);p.priceCents=row.priceCents;p.compareAtPriceCents=row.compareAtPriceCents;p.description=row.description;}
    writeFileSync(file,JSON.stringify(catalog,null,2)+'\n');
  }
  const pricing=read('prisma/truckload-selling-prices.json');
  pricing.priceAdjustment={operation:OPERATION,amountCents:INCREASE,appliedAt:applied.appliedAt};
  for(const p of pricing.products){const change=applied.products.find((x:any)=>x.externalSku===p.externalSku);if(change){p.basePriceCents=change.previousPriceCents;p.priceCents=change.priceCents;}}
  writeFileSync('prisma/truckload-selling-prices.json',JSON.stringify(pricing,null,2)+'\n');
  writeFileSync('docs/PRICE-INCREASE-10000.json',JSON.stringify(applied,null,2)+'\n');
  console.log(JSON.stringify({updated:applied.updated,addedUSDPerProduct:10000,quoteOnlyUnchanged:applied.unpricedUnchanged,alreadyApplied:!!already,verified:true,backup:applied.backup}));
}
main().catch(e=>{console.error(e.message||'Price increase failed');process.exitCode=1;}).finally(()=>db.$disconnect());
