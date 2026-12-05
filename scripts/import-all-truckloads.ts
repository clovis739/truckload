/** Preview by default. --apply adds new listings as drafts, without changing existing listings.
 * Staging is deliberate: this database may serve production, but newly downloaded images are local
 * until deployment. Source prices in EUR or per-item/per-pallet prices are never used as USD load prices.
 */
import { db } from '../src/lib/db';
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { z } from 'zod';

const productSchema = z.object({
  supplier:z.string(),externalSku:z.string().min(1),slug:z.string().regex(/^[a-z0-9-]+$/),
  url:z.string().url(),title:z.string().min(3),description:z.string().min(30),categorySlug:z.string(),
  priceCents:z.number().int().nonnegative(),sourcePriceCents:z.number().int().nonnegative(),currency:z.string(),priceBasis:z.string(),
  condition:z.enum(['NEW','MIXED','CUSTOMER_RETURN','SHELF_PULL','SALVAGE']),conditionText:z.string(),
  shipsFrom:z.string(),delivery:z.string(),palletCount:z.number().int().nonnegative(),units:z.number().int().nonnegative(),
  status:z.literal('DRAFT'),available:z.literal(0),lotSize:z.literal('TRUCKLOAD'),brand:z.string(),
  images:z.array(z.string().regex(/^\/images\/products\/[a-f0-9]{24}\.(jpg|png|webp|avif)$/)),
});
const canonical = (value:string|null|undefined) => {
  if(!value)return '';
  try{const u=new URL(value);return u.hostname.replace(/^www\./,'')+u.pathname.replace(/\/$/,'');}catch{return '';}
};
async function main() {
  const snapshot=JSON.parse(readFileSync('prisma/six-source-truckloads.json','utf8'));
  let products=z.array(productSchema).parse(snapshot.products);
  if(products.length!==snapshot.total||new Set(products.map(p=>p.externalSku)).size!==products.length)throw Error('Invalid or duplicate source snapshot');
  if(existsSync('prisma/catalog-selection.json')){
    const selection=JSON.parse(readFileSync('prisma/catalog-selection.json','utf8'));
    const allowed=new Set<string>(selection.externalSkus);
    products=products.filter(p=>allowed.has(p.externalSku));
    if(products.length!==allowed.size)throw Error('Selected catalog products are missing from the source snapshot');
  }
  if(snapshot.sources.length!==6)throw Error('All six source catalogs must be captured before import');
  for(const source of snapshot.sources)if(source.expected&&source.expected!==source.discovered)throw Error(`Incomplete pagination: ${source.supplier}`);
  for(const p of products){
    if(p.priceCents>0&&(p.currency!=='USD'||p.priceBasis!=='full truckload'||p.priceCents!==p.sourcePriceCents))throw Error(`Unsafe load pricing: ${p.externalSku}`);
    for(const image of p.images)if(!existsSync(`public${image}`))throw Error(`Missing local image: ${p.externalSku}`);
  }
  const before=await db.lot.findMany({orderBy:{id:'asc'},select:{id:true,slug:true,externalSku:true,externalUrl:true,title:true,description:true,priceCents:true,compareAtPriceCents:true,status:true,available:true,images:true,shipsFrom:true}});
  const skus=new Set(before.map(p=>p.externalSku));const urls=new Set(before.map(p=>canonical(p.externalUrl)).filter(Boolean));
  const slugs=new Set(before.map(p=>p.slug));const skipped:{externalSku:string;reason:string}[]=[];
  const pending=products.filter(p=>{
    const duplicate=skus.has(p.externalSku)||urls.has(canonical(p.url));
    if(duplicate)skipped.push({externalSku:p.externalSku,reason:'Same supplier SKU or source URL already imported'});
    return !duplicate;
  });
  for(const p of pending){
    if(slugs.has(p.slug))p.slug+=`-${createHash('sha256').update(p.externalSku).digest('hex').slice(0,8)}`;
    if(slugs.has(p.slug))throw Error(`Duplicate slug ${p.slug}`);slugs.add(p.slug);
  }
  const summary={mode:process.argv.includes('--apply')?'apply':'preview',captured:products.length,pendingDrafts:pending.length,alreadyPresent:skipped.length,existingProducts:before.length,missingAllPhotos:pending.filter(p=>!p.images.length).length};
  console.log(JSON.stringify(summary));
  if(!process.argv.includes('--apply'))return;
  mkdirSync('tmp/six-source-truckloads',{recursive:true});
  const backup=`tmp/six-source-truckloads/pre-import-${Date.now()}.json`;
  writeFileSync(backup,JSON.stringify({products:before},null,2));
  const seller=await db.seller.findFirst({where:{user:{role:'ADMIN'}},orderBy:{createdAt:'asc'},select:{id:true}});
  if(!seller)throw Error('Owner store missing');
  const categories=new Map((await db.category.findMany({select:{slug:true,id:true}})).map(c=>[c.slug,c.id]));
  const created=[];
  // Independent creates make interruption recovery idempotent. Existing records are never updated.
  for(const p of pending){
    const categoryId=categories.get(p.categorySlug);if(!categoryId)throw Error(`Missing category ${p.categorySlug}`);
    created.push(await db.lot.create({data:{
      sellerId:seller.id,categoryId,slug:p.slug,sku:`PP-${p.externalSku}`,externalSku:p.externalSku,externalUrl:p.url,
      title:p.title,description:p.description,condition:p.condition,sourceCondition:p.conditionText,sourceDelivery:p.delivery,
      sourceOriginalPriceCents:p.currency==='USD'&&p.priceBasis==='full truckload'?p.sourcePriceCents:null,priceCents:p.priceCents,compareAtPriceCents:0,msrpCents:0,
      lotSize:'TRUCKLOAD',palletCount:p.palletCount,units:p.units,weightLbs:0,shipsFrom:p.shipsFrom,brand:p.brand,
      images:p.images.join('\n'),status:'DRAFT',available:0,featured:false,
    },select:{id:true,slug:true,externalSku:true,status:true}}));
  }
  const after=await db.lot.findMany({where:{id:{in:before.map(p=>p.id)}},orderBy:{id:'asc'},select:{id:true,slug:true,externalSku:true,externalUrl:true,title:true,description:true,priceCents:true,compareAtPriceCents:true,status:true,available:true,images:true,shipsFrom:true}});
  if(JSON.stringify(before)!==JSON.stringify(after))throw Error('Existing products changed during import; compare backup before proceeding');
  // Append portable records while retaining previous SKUs, prices, status, and all existing content.
  for(const file of ['prisma/owned-catalog.json','prisma/fresh-catalog.json']){
    if(!existsSync(file))continue;
    const catalog=JSON.parse(readFileSync(file,'utf8'));
    writeFileSync(`tmp/six-source-truckloads/${file.split('/').at(-1)}.before.json`,JSON.stringify(catalog,null,2));
    const existing=new Set(catalog.products.map((p:any)=>p.externalSku));
    const saved=await db.lot.findMany({where:{externalSku:{in:products.map(p=>p.externalSku)}},include:{category:{select:{slug:true}}}});
    for(const p of saved)if(!existing.has(p.externalSku))catalog.products.push({slug:p.slug,sku:p.sku,externalSku:p.externalSku,externalUrl:p.externalUrl,title:p.title,description:p.description,condition:p.condition,sourceCondition:p.sourceCondition,sourceDelivery:p.sourceDelivery,sourceOriginalPriceCents:p.sourceOriginalPriceCents,priceCents:p.priceCents,compareAtPriceCents:p.compareAtPriceCents,msrpCents:p.msrpCents,units:p.units,palletCount:p.palletCount,weightLbs:p.weightLbs,shipsFrom:p.shipsFrom,available:p.available,status:p.status,featured:p.featured,lotSize:p.lotSize,brand:p.brand,images:p.images.split('\n').filter(Boolean),categorySlug:p.category.slug,subcategorySlug:null,manifest:[]});
    writeFileSync(file,JSON.stringify(catalog,null,2)+'\n');
  }
  const result={...summary,importedAt:new Date().toISOString(),created:created.length,existingPreserved:before.length,backup,products:created,skipped};
  const resultFile=existsSync('prisma/catalog-selection.json')?'docs/SIX-SOURCE-TRUCKLOAD-REIMPORT.json':'docs/SIX-SOURCE-TRUCKLOAD-IMPORT.json';
  writeFileSync(resultFile,JSON.stringify(result,null,2)+'\n');
  console.log(JSON.stringify({created:created.length,existingPreserved:before.length,allNewProducts:'DRAFT',report:resultFile}));
}
main().catch(error=>{console.error(error?.message||'Import failed');process.exitCode=1;}).finally(()=>db.$disconnect());
