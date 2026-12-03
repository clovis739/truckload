import { db } from '../src/lib/db';
import { readFileSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { z } from 'zod';

const input = z.object({
  supplier:z.enum(['Orotex','Liquidation4Sale','Select Liquidation']), externalSku:z.string().min(1), slug:z.string().regex(/^[a-z0-9-]+$/), url:z.string().url(),
  title:z.string().min(5), description:z.string().min(300), categorySlug:z.string(), priceCents:z.number().int().nonnegative(),
  condition:z.enum(['NEW','MIXED','CUSTOMER_RETURN','SHELF_PULL','SALVAGE']), conditionText:z.string().min(1), lotSize:z.literal('TRUCKLOAD'),
  palletCount:z.number().int().nonnegative(), units:z.number().int().nonnegative(), weightLbs:z.number().int().nonnegative(),
  shipsFrom:z.string().min(2), delivery:z.string().min(10), brand:z.string(), available:z.number().int().nonnegative(), status:z.enum(['ACTIVE','DRAFT','SOLD_OUT']),
  images:z.array(z.string().regex(/^\/images\/products\/[a-f0-9]{24}\.(jpg|png|webp|avif)$/)).min(1),
  specifications:z.record(z.string()), missing:z.array(z.string()),
});
async function main() {
  const snapshot = JSON.parse(readFileSync('prisma/truckload-products.json','utf8'));
  const products = z.array(input).parse(snapshot.products);
  if (products.length !== snapshot.total || new Set(products.map(p=>p.externalSku)).size !== products.length) throw Error('Invalid import snapshot');
  for (const p of products) {
    if (p.status === 'ACTIVE' && p.priceCents <= 0) throw Error('Unpriced truckloads must remain drafts');
    if (p.supplier === 'Orotex' && (!/EXW|Ex Works/i.test(p.delivery) || p.status !== 'DRAFT')) throw Error('Orotex quote-only EXW listings must remain drafts');
    for (const image of p.images) if (!existsSync(`public${image}`)) throw Error(`Missing local photo: ${p.slug}`);
    for (const [label,value] of Object.entries(p.specifications)) if (!p.description.includes(value)) throw Error(`Specification omitted from description: ${p.slug} / ${label}`);
  }
  const existing = await db.lot.findMany({ where:{ externalSku:{ in:products.map(p=>p.externalSku) } }, select:{ id:true, externalSku:true } });
  const skus = new Set(existing.map(p=>p.externalSku));
  const pending = products.filter(p=>!skus.has(p.externalSku));
  console.log(JSON.stringify({ mode:process.argv.includes('--apply')?'apply':'preview', pending:pending.length, alreadyImported:existing.length, active:pending.filter(p=>p.status==='ACTIVE').length, drafts:pending.filter(p=>p.status==='DRAFT').length }));
  if (!process.argv.includes('--apply')) return;
  const seller = await db.seller.findFirst({ where:{ user:{ role:'ADMIN' } }, orderBy:{ createdAt:'asc' }, select:{ id:true } });
  if (!seller) throw Error('Owner store not found');
  const categories = new Map((await db.category.findMany({ select:{ id:true,slug:true } })).map(c=>[c.slug,c.id]));
  const before = await db.lot.findMany({ select:{ id:true,priceCents:true,status:true,available:true,images:true,shipsFrom:true } });
  mkdirSync('tmp',{recursive:true});
  const backup = `tmp/truckload-import-${Date.now()}.json`;
  writeFileSync(backup,JSON.stringify({ products:before },null,2));
  const created = await db.$transaction(async tx => {
    const rows: { id:string; slug:string; status:string }[] = [];
    for (const p of pending) {
      const categoryId = categories.get(p.categorySlug);
      if (!categoryId) throw Error(`Unknown category: ${p.categorySlug}`);
      rows.push(await tx.lot.create({ data:{
        sellerId:seller.id, categoryId, externalSku:p.externalSku, externalUrl:p.url, slug:p.slug, sku:`PP-${p.externalSku}`,
        title:p.title,description:p.description,condition:p.condition,sourceCondition:p.conditionText,sourceDelivery:p.delivery,
        priceCents:p.priceCents,compareAtPriceCents:0,msrpCents:0,available:p.available,status:p.status,featured:false,
        lotSize:p.lotSize,palletCount:p.palletCount,units:p.units,weightLbs:p.weightLbs,shipsFrom:p.shipsFrom,brand:p.brand,
        images:p.images.join('\n'),source:'',
      }, select:{ id:true,slug:true,status:true } }));
    }
    return rows;
  },{maxWait:20000,timeout:60000});
  const after = await db.lot.findMany({ where:{ id:{ in:before.map(p=>p.id) } }, select:{ id:true,priceCents:true,status:true,available:true,images:true,shipsFrom:true } });
  const afterById = new Map(after.map(p=>[p.id,p]));
  if (before.some(p=>JSON.stringify(p)!==JSON.stringify(afterById.get(p.id)))) throw Error('An existing product changed during import; inspect the backup');
  const verified = await db.lot.count({ where:{ externalSku:{ in:products.map(p=>p.externalSku) } } });
  if (verified !== products.length) throw Error('Imported truckload count did not match');
  const result = { importedAt:new Date().toISOString(),created:created.length,existingPreserved:before.length,verified,products:created,backup };
  writeFileSync('docs/TRUCKLOAD-IMPORT-RESULT.json',JSON.stringify(result,null,2)+'\n');
  console.log(JSON.stringify(result));
}
main().catch(error=>{console.error(error?.code || error?.message || 'Import failed');process.exitCode=1;}).finally(()=>db.$disconnect());
