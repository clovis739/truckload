/** Owner-approved final per-item ceilings; exact quantities only, never increases an existing price. */
import {db} from '../src/lib/db';
import {Prisma} from '@prisma/client';
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
const read=(file:string)=>JSON.parse(readFileSync(file,'utf8'));
function ceiling(title:string){
 if(/designer|\bsuits?\b/i.test(title))return 2000;
 if(/\bmen['’]?s\b|\bmens\b|polo|dress shirts?/i.test(title)&&!/women/i.test(title))return 1700;
 return 1600;
}
async function main(){
 const selection=read('prisma/catalog-selection.json');
 const rows=await db.lot.findMany({where:{externalSku:{in:selection.externalSkus}},include:{category:{select:{slug:true}}},orderBy:{id:'asc'}});
 const clothing=rows.filter(p=>p.category.slug==='apparel'||/\bclothing\b|\bapparel\b|\bjeans\b|\bsuits\b|\bshirts?\b/i.test(p.title));
 const changes=clothing.filter(p=>p.units>0&&p.priceCents/p.units>2000).map(p=>{
   const unitPriceCents=ceiling(p.title),priceCents=p.units*unitPriceCents;
   assert.ok(priceCents<p.priceCents);
   let description=p.description.replace(/PRICE PER (PIECE|SUIT|SET|PAIR|ITEM):\s*\$[\d,.]+/gi,(_all,label)=>`PRICE PER ${label}: $${(unitPriceCents/100).toFixed(2)}`)
    .replace(/((?:Pallet lot|Truckload) merchandise price:)\s*\$[\d,.]+\s*USD\./gi,`$1 $${(priceCents/100).toFixed(2)} USD.`)
    .replace(/Price per (piece|suit|set|pair|item):\s*\$[\d,.]+\s*USD\./gi,`Price per item: $${(unitPriceCents/100).toFixed(2)} USD.`);
   const unitLine=`Price per item: $${(unitPriceCents/100).toFixed(2)} USD. The complete lot contains ${p.units.toLocaleString('en-US')} items and costs $${(priceCents/100).toFixed(2)} USD before freight.`;
   description=description.replace(/\n\nPrice per item: [^\n]+$/, '');
   description+='\n\n'+unitLine;
   return {id:p.id,externalSku:p.externalSku,title:p.title,units:p.units,previousPriceCents:p.priceCents,previousUnitPriceCents:p.priceCents/p.units,unitPriceCents,priceCents,description,before:p};
 });
 const summary={mode:process.argv.includes('--apply')?'apply':'preview',clothingListings:clothing.length,updates:changes.length,unknownQuantitiesPreserved:clothing.filter(p=>p.units<=0).length,changes:changes.map(({before,description,...p})=>p)};
 console.log(JSON.stringify(summary));if(!process.argv.includes('--apply')||!changes.length)return;
 const backup=`tmp/clothing-cleanup/unit-price-${Date.now()}`;mkdirSync(backup,{recursive:true});writeFileSync(`${backup}/products.json`,JSON.stringify(rows,null,2));
 const snapshots=['prisma/owned-catalog.json','prisma/fresh-catalog.json','prisma/truckload-selling-prices.json'].map(file=>{const text=readFileSync(file,'utf8');writeFileSync(`${backup}/${file.split('/').at(-1)}`,text);const data=JSON.parse(text);for(const p of changes)assert.ok(data.products.some((row:any)=>row.externalSku===p.externalSku));return {file,data};});
 await db.$transaction(async tx=>{
   const values=Prisma.join(changes.map(p=>Prisma.sql`(${p.id},${p.previousPriceCents}::integer,${p.units}::integer,${p.before.description},${p.priceCents}::integer,${p.description})`));
   const count=await tx.$executeRaw(Prisma.sql`UPDATE "Lot" AS lot SET "priceCents"=v.new_price,description=v.description FROM (VALUES ${values}) AS v(id,old_price,units,old_description,new_price,description) WHERE lot.id=v.id AND lot."priceCents"=v.old_price AND lot.units=v.units AND lot.description=v.old_description`);assert.equal(count,changes.length,'Concurrent product changes prevented the price update');
 },{maxWait:20000,timeout:60000});
 const after=await db.lot.findMany({where:{externalSku:{in:selection.externalSkus}},orderBy:{id:'asc'}});
 for(const row of rows){const {category,...before}=row;const update=changes.find(p=>p.id===row.id);const saved=after.find(p=>p.id===row.id)!;assert.deepEqual(saved,{...before,...(update?{priceCents:update.priceCents,description:update.description}:{})});if(update)assert.equal(saved.priceCents/saved.units,update.unitPriceCents);}
 for(const {file,data}of snapshots){for(const p of data.products){const update=changes.find(row=>row.externalSku===p.externalSku);if(!update)continue;p.priceCents=update.priceCents;
   if(file.includes('selling-prices')){p.ownerUnitPriceCents=update.unitPriceCents;p.ownerPricedUnits=update.units;p.basis=`Owner-set final selling price: ${update.units} items at $${(update.unitPriceCents/100).toFixed(2)} each; overrides earlier markup.`;}
   else p.description=update.description;
 }writeFileSync(file,JSON.stringify(data,null,2)+'\n');}
 writeFileSync('docs/CLOTHING-UNIT-PRICE-RESULT.json',JSON.stringify({...summary,updatedAt:new Date().toISOString(),backup,onlyPricesAndDescriptionsChanged:true},null,2)+'\n');
 console.log(JSON.stringify({applied:changes.length,otherListingsPreserved:true,stockImagesQuantitiesPreserved:true,backup}));
}
main().catch(error=>{console.error(error.message);process.exitCode=1;}).finally(()=>db.$disconnect());
