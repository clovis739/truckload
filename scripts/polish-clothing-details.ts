/** Improve clothing merchandising prose without changing pricing or inventing load facts. */
import {db} from '../src/lib/db';
import {Prisma} from '@prisma/client';
import {readFileSync,writeFileSync,mkdirSync,existsSync} from 'node:fs';
import assert from 'node:assert/strict';
const read=(file:string)=>JSON.parse(readFileSync(file,'utf8'));
const copyFor=(title:string)=>{
 if(/jeans|denim/i.test(title))return 'Give shoppers more ways to find their next favorite fit with a denim-focused restock. Build displays around the styles and sizes described in this lot, then create individual listings for the pieces you select. One bulk assortment gives you room to plan several coordinated resale offers from the same intake.';
 if(/suits|dress shirts/i.test(title))return 'Bring a sharper focus to your occasionwear selection with a dedicated clothing assortment. Organize the stated sizes and styles into clear product listings that help customers shop for work, events and everyday dressing. Use the full load details to plan a focused restock around the customers your store serves.';
 if(/men.s|mens|polo/i.test(title)&&!/women/i.test(title))return 'Give your menswear section a fresh reason for shoppers to stop and browse. Group the stated styles and sizes into easy-to-shop selections, with clear photos and condition notes for each piece. A focused bulk purchase can become several coordinated collections for your shop or online storefront.';
 if(/undergarment|intimate/i.test(title))return 'Build a more complete clothing selection around the categories your customers look for. Review the stated assortment, packaging and condition before choosing how to organize the merchandise for resale. Clear size information and individual product descriptions help turn a bulk intake into an easier shopping experience.';
 if(/donation/i.test(title))return 'Give your resale selection a discovery-led refresh with a varied clothing intake. Sort the assortment by garment type, size and condition to build displays that suit your shop. Thoughtful presentation helps customers see the individual pieces within a bulk clothing purchase.';
 return 'Give shoppers a new reason to explore your clothing selection with your next bulk restock. Organize the stated assortment into size, style and condition groups that make browsing easier in store or online. Build coordinated displays and individual listings around the pieces you select, using the full load details to plan the intake that fits your business.';
};
async function main(){
 const selection=read('prisma/catalog-selection.json');
 const before=await db.lot.findMany({where:{externalSku:{in:selection.externalSkus}},include:{category:{select:{slug:true}}},orderBy:{id:'asc'}});
 const previous=existsSync('prisma/clothing-detail-copy.json')?read('prisma/clothing-detail-copy.json').products:[];
 const prepared=before.filter(p=>p.category.slug==='apparel'||/\bclothing\b|\bapparel\b|\bjeans\b|\bsuits\b|\bshirts?\b/i.test(p.title)).map(p=>{
  const old=previous.find((row:any)=>row.externalSku===p.externalSku);let original=p.description;
  if(old&&original.startsWith(old.copy+'\n\n'))original=original.slice(old.copy.length+2);
  const copy=copyFor(p.title),description=copy+'\n\n'+original;
  const condition=/return|mixed/i.test(p.sourceCondition||'')?p.condition:/\bnew\b|overstock/i.test(p.sourceCondition||'')?'NEW':p.condition;
  return {id:p.id,externalSku:p.externalSku,title:p.title,copy,description,condition,before:p};
 });
 const pending=prepared.filter(p=>p.description!==p.before.description||p.condition!==p.before.condition);
 mkdirSync('docs',{recursive:true});writeFileSync('docs/CLOTHING-COPY-PREVIEW.md','# Clothing description additions\n\n'+prepared.map(p=>`## ${p.title}\n\n${p.copy}`).join('\n\n')+'\n');
 console.log(JSON.stringify({mode:process.argv.includes('--apply')?'apply':'preview',clothingListings:prepared.length,updates:pending.length,conditionCorrections:prepared.filter(p=>p.condition!==p.before.condition).length,pricesChanged:0}));
 if(!process.argv.includes('--apply')||!pending.length)return;
 const backup=`tmp/clothing-cleanup/copy-backup-${Date.now()}`;mkdirSync(backup,{recursive:true});writeFileSync(`${backup}/products.json`,JSON.stringify(before,null,2));
 for(const file of ['prisma/owned-catalog.json','prisma/fresh-catalog.json'])writeFileSync(`${backup}/${file.split('/').at(-1)}`,readFileSync(file));
 await db.$transaction(async tx=>{
  const values=Prisma.join(pending.map(p=>Prisma.sql`(${p.id},${p.before.description},${p.description},${p.condition})`));
  const count=await tx.$executeRaw(Prisma.sql`UPDATE "Lot" AS lot SET description=v.description,condition=v.condition FROM (VALUES ${values}) AS v(id,old_description,description,condition) WHERE lot.id=v.id AND lot.description=v.old_description`);assert.equal(count,pending.length);
 },{maxWait:20000,timeout:60000});
 const after=await db.lot.findMany({where:{id:{in:prepared.map(p=>p.id)}},orderBy:{id:'asc'}});
 for(const p of prepared){const saved=after.find(row=>row.id===p.id)!;const {category,...old}=p.before;assert.deepEqual(saved,{...old,description:p.description,condition:p.condition});}
 for(const file of ['prisma/owned-catalog.json','prisma/fresh-catalog.json']){const catalog=read(file);for(const p of catalog.products){const updated=prepared.find(row=>row.externalSku===p.externalSku);if(updated){p.description=updated.description;p.condition=updated.condition;}}writeFileSync(file,JSON.stringify(catalog,null,2)+'\n');}
 writeFileSync('prisma/clothing-detail-copy.json',JSON.stringify({products:prepared.map(({externalSku,copy})=>({externalSku,copy}))},null,2)+'\n');
 writeFileSync('docs/CLOTHING-COPY-RESULT.json',JSON.stringify({updatedAt:new Date().toISOString(),updated:pending.length,pricesAndOtherFieldsPreserved:true,backup},null,2)+'\n');
 console.log('Clothing copy saved; all prices, quantities, images and stock preserved.');
}
main().catch(error=>{console.error(error.message);process.exitCode=1;}).finally(()=>db.$disconnect());
