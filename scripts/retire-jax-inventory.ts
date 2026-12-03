import { db } from "../src/lib/db";
import { readFileSync, writeFileSync, existsSync, mkdirSync } from "node:fs";
import { isJaxInventory } from "../src/lib/jax-inventory";

const apply = process.argv.includes("--apply");
const legacy = existsSync("prisma/jax-attribution-backup.json") ? JSON.parse(readFileSync("prisma/jax-attribution-backup.json", "utf8")) as {id:string}[] : [];
const legacyIds = new Set(legacy.map(row => row.id));
const select = { id:true, slug:true, externalSku:true, externalUrl:true, images:true, status:true, featured:true, _count:{select:{orderItems:true}} } as const;

async function main() {
  const lots = await db.lot.findMany({select});
  const matches = lots.filter(lot => isJaxInventory(lot, legacyIds));
  const changes = matches.filter(lot => lot.status !== "DRAFT" || lot.featured);
  console.log(JSON.stringify({mode:apply?"apply":"preview",totalLots:lots.length,jaxLots:matches.length,toRetire:changes.length,orderReferencesPreserved:matches.reduce((n,lot)=>n+lot._count.orderItems,0),nonJaxLots:lots.length-matches.length}));
  if (!apply) return;
  mkdirSync("tmp",{recursive:true});
  const backup=`tmp/jax-retirement-${Date.now()}.json`;
  writeFileSync(backup,JSON.stringify({at:new Date().toISOString(),lots:changes.map(({id,slug,status,featured})=>({id,slug,status,featured}))},null,2));
  const result=await db.lot.updateMany({where:{id:{in:changes.map(lot=>lot.id)}},data:{status:"DRAFT",featured:false}});
  const after=await db.lot.findMany({select});
  if (after.some(lot=>isJaxInventory(lot,legacyIds)&&(lot.status!=="DRAFT"||lot.featured))) throw new Error("Jax verification failed: a listing remains public");
  for(const original of lots.filter(lot=>!isJaxInventory(lot,legacyIds))) {
    const current=after.find(lot=>lot.id===original.id);
    if(!current||current.status!==original.status||current.featured!==original.featured) throw new Error("Non-Jax inventory changed; review backup before continuing");
  }
  let snapshotRemoved=0;
  if(existsSync("prisma/fresh-catalog.json")) {
    const raw=readFileSync("prisma/fresh-catalog.json","utf8");
    const snapshot=JSON.parse(raw);
    const kept=snapshot.products.filter((product:Parameters<typeof isJaxInventory>[0])=>!isJaxInventory(product,legacyIds));
    snapshotRemoved=snapshot.products.length-kept.length;
    if(snapshotRemoved) {
      writeFileSync(backup.replace(".json","-catalog.json"),raw);
      snapshot.products=kept;
      writeFileSync("prisma/fresh-catalog.json",JSON.stringify(snapshot,null,2)+"\n");
    }
  }
  console.log(JSON.stringify({retired:result.count,remainingPublicJax:0,nonJaxVerified:lots.length-matches.length,snapshotRemoved,backup}));
}
main().catch(error=>{console.error("Inventory retirement failed:",error?.code??error?.name??"Unknown error");process.exitCode=1;}).finally(()=>db.$disconnect());
