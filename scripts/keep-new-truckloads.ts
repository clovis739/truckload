/** Keep exactly the 171 products created by the six-source import. Preview unless --apply. */
import { db } from '../src/lib/db';
import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { resolve, sep } from 'node:path';

async function main() {
  const report=JSON.parse(readFileSync('docs/SIX-SOURCE-TRUCKLOAD-IMPORT.json','utf8'));
  const keep=report.products as {id:string;slug:string;externalSku:string}[];
  if(report.created!==171||keep.length!==171||new Set(keep.map(p=>p.id)).size!==171)throw Error('Expected exactly 171 newly imported product IDs');
  const initialPath=resolve(report.backup);
  if(!initialPath.startsWith(resolve('tmp/six-source-truckloads')+sep))throw Error('Unexpected original backup path');
  const original=JSON.parse(readFileSync(initialPath,'utf8')).products as {id:string}[];
  if(original.length!==369)throw Error('Expected original 369-product catalog');
  const oldIds=original.map(p=>p.id);
  const keepIds=keep.map(p=>p.id);
  if(oldIds.some(id=>keepIds.includes(id)))throw Error('Keep/remove sets overlap');
  const lots=await db.lot.findMany({include:{manifest:true,cartItems:true,favorites:true}});
  for(const p of keep){
    const current=lots.find(lot=>lot.id===p.id);
    if(!current||current.externalSku!==p.externalSku||current.slug!==p.slug)throw Error(`Keep-set mismatch: ${p.externalSku}`);
  }
  if(lots.some(p=>!keepIds.includes(p.id)&&!oldIds.includes(p.id)))throw Error('Unexpected products added since the import; refusing to delete them');
  const remove=lots.filter(p=>oldIds.includes(p.id));
  const orderItems=await db.orderItem.findMany({where:{lotId:{in:oldIds}},orderBy:{id:'asc'}});
  const archiveIds=[...new Set(orderItems.map(p=>p.lotId))];
  console.log(JSON.stringify({mode:process.argv.includes('--apply')?'apply':'preview',current:lots.length,keep:keep.length,delete:remove.length-archiveIds.length,archiveForOrderHistory:archiveIds.length,orderReferences:orderItems.length,keptStatuses:[...new Set(lots.filter(p=>keepIds.includes(p.id)).map(p=>p.status))]}));
  if(!process.argv.includes('--apply'))return;
  const backupDir=`tmp/catalog-replacement-${Date.now()}`;mkdirSync(backupDir,{recursive:true});
  // Full product rows, manifests, favorites and carts are backed up before any deletion.
  writeFileSync(`${backupDir}/database-products.json`,JSON.stringify({at:new Date().toISOString(),lots,orderItems},null,2));
  const files=['prisma/owned-catalog.json','prisma/fresh-catalog.json'];
  const prepared=files.filter(existsSync).map(file=>{
    const raw=readFileSync(file,'utf8');writeFileSync(`${backupDir}/${file.split('/').at(-1)}`,raw);
    const catalog=JSON.parse(raw);catalog.products=catalog.products.filter((p:{externalSku:string})=>keep.some(k=>k.externalSku===p.externalSku));
    if(catalog.products.length!==171||new Set(catalog.products.map((p:{externalSku:string})=>p.externalSku)).size!==171)throw Error(`Portable catalog keep-set mismatch: ${file}`);
    return {file,catalog};
  });
  const keptBefore=lots.filter(p=>keepIds.includes(p.id)).map(({manifest,cartItems,favorites,...p})=>p).sort((a,b)=>a.id.localeCompare(b.id));
  const deleted=await db.$transaction(async tx=>{
    const currentRefs=await tx.orderItem.findMany({where:{lotId:{in:oldIds}},orderBy:{id:'asc'}});
    if(JSON.stringify(currentRefs)!==JSON.stringify(orderItems))throw Error('Order references changed; aborting removal');
    // Keep the row required by the historical order, hidden from both public and current admin inventory.
    await tx.lot.updateMany({where:{id:{in:archiveIds}},data:{status:'DRAFT',available:0,featured:false,source:'ARCHIVED_ORDER_HISTORY'}});
    await tx.cartItem.deleteMany({where:{lotId:{in:archiveIds}}});
    await tx.favorite.deleteMany({where:{lotId:{in:archiveIds}}});
    const result=await tx.lot.deleteMany({where:{id:{in:oldIds.filter(id=>!archiveIds.includes(id))}}});
    if(await tx.lot.count({where:{source:{not:'ARCHIVED_ORDER_HISTORY'}}})!==171)throw Error('Unexpected catalog total; rolling back');
    return result.count;
  },{maxWait:20000,timeout:60000});
  const allAfter=await db.lot.findMany();
  const after=allAfter.filter(p=>keepIds.includes(p.id)).sort((a,b)=>a.id.localeCompare(b.id));
  if(JSON.stringify(after)!==JSON.stringify(keptBefore))throw Error('Retained products changed; inspect backup');
  const archives=allAfter.filter(p=>!keepIds.includes(p.id));
  if(archives.length!==archiveIds.length||archives.some(p=>!archiveIds.includes(p.id)||p.source!=='ARCHIVED_ORDER_HISTORY'||p.status!=='DRAFT'||p.available!==0||p.featured))throw Error('Unexpected old product still present');
  if(JSON.stringify(await db.orderItem.findMany({where:{lotId:{in:oldIds}},orderBy:{id:'asc'}}))!==JSON.stringify(orderItems))throw Error('Order history changed');
  for(const {file,catalog}of prepared)writeFileSync(file,JSON.stringify(catalog,null,2)+'\n');
  const selection={version:1,reason:'Retain only the 171 new six-source truckloads requested by the owner',importReport:'docs/SIX-SOURCE-TRUCKLOAD-IMPORT.json',externalSkus:keep.map(p=>p.externalSku).sort()};
  writeFileSync('prisma/catalog-selection.json',JSON.stringify(selection,null,2)+'\n');
  const result={completedAt:new Date().toISOString(),removed:deleted,archivedForOrderHistory:archives.length,retained:after.length,retainedProductsUnchanged:true,orderReferencesPreserved:orderItems.length,backup:backupDir,keptProducts:keep};
  writeFileSync('docs/CATALOG-REPLACEMENT-RESULT.json',JSON.stringify(result,null,2)+'\n');
  console.log(JSON.stringify({removed:deleted,archivedForOrderHistory:archives.length,retained:after.length,retainedProductsUnchanged:true,backup:backupDir}));
}
main().catch(error=>{console.error(error?.message||'Catalog replacement failed');process.exitCode=1;}).finally(()=>db.$disconnect());
