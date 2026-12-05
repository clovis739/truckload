/** Publish the selected catalog with verified prices; no orders or emails are created. Preview by default. */
import { db } from '../src/lib/db';
import { Prisma } from '@prisma/client';
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
import assert from 'node:assert/strict';
import { cleanProductPhotos } from '../src/lib/product-photos';
import { displayImage, OPT_WIDTHS } from '../src/lib/mediaUrls';
import { adjustedCatalogPrice } from '../src/lib/catalog-price-adjustment';

const read=(p:string)=>JSON.parse(readFileSync(p,'utf8'));
// Each allocation below is explicitly offered in the captured supplier description.
const configurations:Record<string,{cents:number;note:string;origin?:string;units?:number;pallets?:number}>={
  'SSW-TL-1113':{cents:1849500,note:'24-pallet Florida configuration.',origin:'Florida',pallets:24},
  'SSW-TL-1131':{cents:899500,note:'8,000–10,000-piece configuration, with the advertised 30–40% food mix.'},
  'SSW-TL-1137':{cents:1335000,note:'15,000-piece minimum allocation at $0.89 per piece.',units:15000},
  'SSW-TL-518':{cents:900000,note:'24-pallet configuration at $375 per pallet.',pallets:24},
  'SSW-TL-665':{cents:1420000,note:'6-foot, 24-pallet configuration.',pallets:24},
  'SSW-TL-668':{cents:1499500,note:'Rhode Island, 24-pallet / 480-box configuration.',origin:'Rhode Island',pallets:24},
  'SSW-TL-743':{cents:1267992,note:'24-pallet configuration at $528.33 per pallet.',pallets:24},
  'SSW-TL-813':{cents:5479200,note:'24-pallet configuration at $2,283 per pallet.',pallets:24},
  'SSW-TL-875':{cents:1232500,note:'Advertised 24-pallet base load. Additional pallets are not included.',pallets:24},
  'SSW-TL-888':{cents:685000,note:'Georgia, 24-pallet configuration.',origin:'Georgia',pallets:24},
};
async function main(){
  const selection=read('prisma/catalog-selection.json');const allowed=new Set<string>(selection.externalSkus);
  assert.ok(allowed.size > 0);
  const capture=read('prisma/six-source-truckloads.json');
  const priceAdjustment=existsSync('prisma/truckload-selling-prices.json')?read('prisma/truckload-selling-prices.json').priceAdjustment:undefined;
  const source=capture.products.filter((p:any)=>allowed.has(p.externalSku));assert.equal(source.length,allowed.size);
  const fx=read('tmp/storefront-rollout/exchange-rate.json');
  assert.equal(fx.base,'EUR');assert.equal(fx.quote,'USD');assert.ok(fx.rate>0.5&&fx.rate<2&&/^2026-12-04$/.test(fx.date));
  const current=await db.lot.findMany({where:{externalSku:{in:[...allowed]}}});assert.equal(current.length,allowed.size);
  const bySku=new Map(current.map(p=>[p.externalSku,p]));
  const updates=source.map((p:any)=>{
    const lot=bySku.get(p.externalSku)!;assert.ok(lot);
    const config=configurations[p.externalSku];
    let cents=p.priceCents as number;let basis='Published USD whole-truckload price';
    if(p.currency==='EUR'){assert.ok(p.sourcePriceCents>0);cents=Math.round(p.sourcePriceCents*fx.rate);basis=`EUR ${ (p.sourcePriceCents/100).toFixed(2) } × ${fx.rate} USD/EUR (ECB ${fx.date})`;}
    else if(config){cents=config.cents;basis=config.note;}
    const adjusted=adjustedCatalogPrice(cents,priceAdjustment);
    if(adjusted!==cents){basis+=` + owner selling-price adjustment $${((adjusted-cents)/100).toFixed(2)}`;cents=adjusted;}
    assert.ok(Number.isSafeInteger(cents)&&cents>=0);
    const images=cleanProductPhotos(lot.images);
    assert.equal(images.length,p.images.length,`Incomplete displayed gallery: ${p.slug}`);
    for(const src of images){assert.ok(existsSync(`public${src}`));for(const w of OPT_WIDTHS)assert.ok(existsSync(`public${displayImage(src,w)}`),`Missing resized photo ${p.slug}: ${w}`);}
    const description=[p.sourceDescription,'Published specifications',...Object.entries(p.specifications).map(([k,v])=>`${k}: ${v}`),
      'Pricing',cents>0?`Truckload merchandise price: $${(cents/100).toFixed(2)} USD.${config?' '+config.note:''}`:'Contact us for the full-truckload price. Per-item, per-pallet or variable supplier figures in the description are not a complete-load quote.',
      'Delivery',p.delivery,'Availability', 'Confirm the allocated merchandise, product condition, current availability and freight arrangements before payment.'
    ].join('\n\n');
    assert.ok(description.includes(p.sourceDescription));
    return {id:lot.id,externalSku:p.externalSku,slug:lot.slug,priceCents:cents,status:cents>0?'ACTIVE':'QUOTE_ONLY',available:cents>0?1:0,description,
      shipsFrom:config?.origin||p.shipsFrom,units:config?.units||p.units,palletCount:config?.pallets||p.palletCount,sourceOriginalPriceCents:null,basis,currency:p.currency,sourcePriceCents:p.sourcePriceCents};
  });
  const summary={selected:allowed.size,checkoutReady:updates.filter((p:any)=>p.priceCents>0).length,quoteOnly:updates.filter((p:any)=>!p.priceCents).length,euroConverted:updates.filter((p:any)=>p.currency==='EUR').length,exchangeRate:fx,imagesVerified:true};
  console.log(JSON.stringify({mode:process.argv.includes('--apply')?'apply':'preview',...summary}));
  if(!process.argv.includes('--apply'))return;
  const dir=`tmp/storefront-rollout/backup-${Date.now()}`;mkdirSync(dir,{recursive:true});
  writeFileSync(`${dir}/products.json`,JSON.stringify(current,null,2));
  for(const file of ['prisma/owned-catalog.json','prisma/fresh-catalog.json'])writeFileSync(`${dir}/${file.split('/').at(-1)}`,readFileSync(file));
  const values=updates.map((p:any)=>Prisma.sql`(${p.id},${p.priceCents},${p.status},${p.available},${p.description},${p.shipsFrom},${p.units},${p.palletCount})`);
  await db.$transaction(async tx=>{
    const count=await tx.$executeRaw(Prisma.sql`UPDATE "Lot" AS l SET "priceCents"=v.price::integer,"status"=v.status,"available"=v.stock::integer,"description"=v.description,"shipsFrom"=v.origin,"units"=v.units::integer,"palletCount"=v.pallets::integer,"sourceOriginalPriceCents"=NULL FROM (VALUES ${Prisma.join(values)}) AS v(id,price,status,stock,description,origin,units,pallets) WHERE l.id=v.id`);
    assert.equal(count,allowed.size);
  },{maxWait:20000,timeout:60000});
  const after=await db.lot.findMany({where:{id:{in:updates.map((p:any)=>p.id)}}});
  for(const expected of updates){const got=after.find(p=>p.id===expected.id)!;assert.ok(got);for(const field of ['priceCents','status','available','description','shipsFrom','units','palletCount']as const)assert.equal(got[field],expected[field]);assert.equal(got.images,bySku.get(got.externalSku)!.images);}
  for(const file of ['prisma/owned-catalog.json','prisma/fresh-catalog.json']){
    const catalog=read(file);assert.equal(catalog.products.length,allowed.size);
    catalog.products=catalog.products.map((p:any)=>{const u=updates.find((u:any)=>u.externalSku===p.externalSku);assert.ok(u);return {...p,priceCents:u.priceCents,status:u.status,available:u.available,description:u.description,shipsFrom:u.shipsFrom,units:u.units,palletCount:u.palletCount,sourceOriginalPriceCents:null};});
    writeFileSync(file,JSON.stringify(catalog,null,2)+'\n');
  }
  writeFileSync('prisma/truckload-selling-prices.json',JSON.stringify({appliedAt:new Date().toISOString(),...summary,priceAdjustment,products:updates.map(({id,externalSku,slug,priceCents,status,basis,currency,sourcePriceCents}:any)=>({id,externalSku,slug,priceCents,status,basis,currency,sourcePriceCents}))},null,2)+'\n');
  writeFileSync('docs/STOREFRONT-ROLLOUT.json',JSON.stringify({...summary,appliedAt:new Date().toISOString(),backup:dir},null,2)+'\n');
  console.log(JSON.stringify({published:allowed.size,checkoutReady:summary.checkoutReady,quoteOnly:summary.quoteOnly,backup:dir}));
}
main().catch(e=>{console.error(e.message||'Publish failed');process.exitCode=1;}).finally(()=>db.$disconnect());
