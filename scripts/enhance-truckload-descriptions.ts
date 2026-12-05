/** Preview/apply factual merchandising introductions; keep the complete original description. */
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {existsSync,mkdirSync,readFileSync,writeFileSync} from 'node:fs';
import {Prisma} from '@prisma/client';
import {db} from '../src/lib/db';

const read=(file:string)=>JSON.parse(readFileSync(file,'utf8'));
const digest=(text:string)=>createHash('sha256').update(text).digest('hex');
const profiles:Record<string,{noun:string;hooks:string[]}>= {
  apparel:{noun:'clothing inventory',hooks:['Give your shoppers their next great wardrobe find.','Make your next clothing restock worth browsing.','Build a clothing assortment your shoppers can explore.']},
  shoes:{noun:'footwear inventory',hooks:['Make room for your shoppers’ next favorite pair.','Put your next footwear restock in motion.','Give your footwear section a fresh buying opportunity.']},
  electronics:{noun:'electronics inventory',hooks:['Build your next restock around the tech your customers look for.','Put your next electronics buying plan into action.','Give your electronics selection a new direction.']},
  'tools-hardware':{noun:'tools and home-improvement inventory',hooks:['Help your shoppers find the starting point for their next project.','Put your next home-improvement restock to work.','Build out the project aisle your customers come looking for.']},
  appliances:{noun:'appliance inventory',hooks:['Make your next appliance restock a considered bulk buy.','Bring a new buying opportunity to your appliance section.','Build your next appliance buying plan around the details that matter.']},
  'toys-baby':{noun:'toy and baby-category inventory',hooks:['Give your family-focused selection something new to explore.','Make room for your next family-category restock.','Build your next buying plan around the family categories you sell.']},
  'grocery-beverages':{noun:'grocery inventory',hooks:['Bring a new buying opportunity to your grocery shelves.','Give your next grocery restock a fresh direction.','Build your next grocery purchase around the assortment your shop needs.']},
  furniture:{noun:'furniture inventory',hooks:['Make room for your shoppers’ next home find.','Give your furniture selection a new starting point.','Build your next showroom restock around a bulk buying opportunity.']},
  'home-kitchen':{noun:'home and kitchen inventory',hooks:['Help your shoppers discover their next home essential.','Bring a new buying opportunity to your home section.','Give your home and kitchen selection something new to explore.']},
  'health-beauty':{noun:'health and beauty inventory',hooks:['Give your personal-care selection a new buying opportunity.','Build your next health and beauty restock with a plan.','Make room for your next personal-care assortment.']},
  'sports-outdoors':{noun:'sports and outdoor inventory',hooks:['Put your next sports and outdoor restock in motion.','Build your next buying plan around your customers’ outdoor interests.','Give your sports section a new buying opportunity.']},
  bedding:{noun:'bedding and household inventory',hooks:['Give your home section its next buying opportunity.','Make room for your shoppers’ next bedroom refresh.','Build your next bedding restock around a bulk buying opportunity.']},
  paper:{noun:'paper-product and diaper inventory',hooks:['Put everyday household categories at the center of your next restock.','Build your next household buying plan around the essentials.','Make room for your next household-category restock.']},
  mystery:{noun:'mystery-box inventory',hooks:['Bring the discovery experience to your next restock.','Give your next bulk buy a treasure-hunt angle.','Build your next mystery-box buying plan with the full load details in view.']},
  bins:{noun:'bin-store inventory',hooks:['Make your next bin refresh an event worth browsing.','Give your bin-store selection its next restock opportunity.','Plan the next assortment your bin-store shoppers will explore.']},
  general:{noun:'liquidation inventory',hooks:['Give your shoppers a new reason to browse.','Make your next restock a bigger buying opportunity.','Build the next chapter of your resale inventory.','Put a new truckload opportunity on your buying shortlist.']},
};
function introduction(p:any,original:string){
  const title=p.title.replace(/\s+/g,' ').trim();
  let group=p.category.slug;
  if(group==='general-merchandise'){
    if(/mystery/i.test(title))group='mystery';
    else if(/bin store|whatnot/i.test(title))group='bins';
    else if(/bedding|domestics|housewares|bed bath/i.test(title))group='bedding';
    else if(/paper products|diapers/i.test(title))group='paper';
    else if(/\btools?\b|hardware|home improvement/i.test(title))group='tools-hardware';
    else if(/health|beauty|personal care|\bHPC\b/i.test(title))group='health-beauty';
    else if(/sporting|sports|outdoor/i.test(title))group='sports-outdoors';
  }
  const profile=profiles[group]||profiles.general;
  const choice=parseInt(digest(p.externalSku).slice(0,8),16);
  const hook=profile.hooks[choice%profile.hooks.length];
  const lead=p.condition==='SALVAGE'?`Explore a recovery-focused bulk buy with ${title}. This load is for buyers equipped to assess, recover or repair salvage merchandise.`:`${hook} Explore ${title} for your next ${profile.noun} restock.`;
  const facts:string[]=[];
  if(p.palletCount>1)facts.push(`${p.palletCount.toLocaleString('en-US')} pallets`);
  if(p.units>0)facts.push(`${p.units.toLocaleString('en-US')} units`);
  const configuration=facts.length?`The listed configuration includes ${facts.join(' and ')}. Use the full assortment and condition details below to plan your intake, storage and resale approach.`:'Explore the load description and gallery below to see how the stated assortment could fit your selling channels.';
  const condition=p.condition==='SALVAGE'?'Allow for damaged, incomplete or nonworking items when evaluating recovery costs.':p.condition==='CUSTOMER_RETURN'?'Build inspection and grading time into your buying plan for this customer-return inventory.':/\bunmanifested\b/i.test(title+' '+original)?'This is an unmanifested buying opportunity; exact contents should not be assumed.':'';
  const action=p.status==='QUOTE_ONLY'?'Interested in this load? Message us on WhatsApp for a full-truckload quote and to confirm the current allocation and freight.':p.status==='ACTIVE'&&p.available>0?'Ready to make this your next restock? Add the load to your cart, or message us on WhatsApp to confirm the allocation and freight before ordering.':'Interested in the next allocation? Contact our team to discuss availability and freight.';
  return {group,intro:[lead,[configuration,condition].filter(Boolean).join(' '),action].join('\n\n')};
}
async function main(){
  const selection=read('prisma/catalog-selection.json');
  const rows=await db.lot.findMany({where:{externalSku:{in:selection.externalSkus}},orderBy:{slug:'asc'},include:{category:{select:{slug:true}}}});
  assert.equal(rows.length,selection.externalSkus.length);
  const previous=existsSync('prisma/truckload-marketing-copy.json')?read('prisma/truckload-marketing-copy.json').products:[];
  const prepared=rows.map(p=>{
    const prior=previous.find((r:any)=>r.externalSku===p.externalSku);
    const original=prior&&p.description.startsWith(prior.intro+'\n\n')?p.description.slice(prior.intro.length+2):p.description;
    assert.ok(original.trim());const {group,intro}=introduction(p,original);
    const description=intro+'\n\n'+original;
    assert.ok(description.endsWith(original));
    return {id:p.id,externalSku:p.externalSku,title:p.title,slug:p.slug,group,intro,description,originalHash:digest(original),before:p.description};
  });
  mkdirSync('docs',{recursive:true});
  writeFileSync('docs/TRUCKLOAD-COPY-PREVIEW.md','# Truckload description introductions\n\nOriginal descriptions, specifications, pricing, freight terms and images remain below each introduction.\n\n'+prepared.map(p=>`## ${p.title}\n\n${p.externalSku} | /lots/${p.slug}\n\n${p.intro}`).join('\n\n')+'\n');
  const pending=prepared.filter(p=>p.description!==p.before);
  console.log(JSON.stringify({mode:process.argv.includes('--apply')?'apply':'preview',products:rows.length,descriptionsToUpdate:pending.length,uniqueIntroductions:new Set(prepared.map(p=>p.intro)).size,groups:[...new Set(prepared.map(p=>p.group))]}));
  if(!process.argv.includes('--apply')||!pending.length)return;
  const backup=`tmp/marketing-copy/backup-${Date.now()}`;mkdirSync(backup,{recursive:true});
  writeFileSync(`${backup}/products.json`,JSON.stringify(rows,null,2));
  const files=['prisma/owned-catalog.json','prisma/fresh-catalog.json'];
  for(const file of files){assert.ok(existsSync(file));writeFileSync(`${backup}/${file.split('/').at(-1)}`,readFileSync(file));}
  const [ordersBefore,reviewsBefore]=await Promise.all([db.order.count(),db.review.count()]);
  await db.$transaction(async tx=>{
    const values=Prisma.join(pending.map(p=>Prisma.sql`(${p.id}, ${p.before}, ${p.description})`));
    const count=await tx.$executeRaw(Prisma.sql`UPDATE "Lot" AS lot SET "description"=v.new_description FROM (VALUES ${values}) AS v(id,old_description,new_description) WHERE lot.id=v.id AND lot.description=v.old_description`);
    assert.equal(count,pending.length,'A concurrent edit prevented a safe update');
  },{maxWait:20000,timeout:60000});
  const after=await db.lot.findMany({where:{id:{in:rows.map(p=>p.id)}},orderBy:{slug:'asc'},include:{category:{select:{slug:true}}}});
  for(let i=0;i<rows.length;i++){
    assert.equal(after[i].description,prepared[i].description);
    assert.deepEqual({...after[i],description:rows[i].description},rows[i],'Fields other than description changed');
  }
  for(const file of files){const catalog=read(file);for(const p of catalog.products){const updated=prepared.find(r=>r.externalSku===p.externalSku);if(updated)p.description=updated.description;}writeFileSync(file,JSON.stringify(catalog,null,2)+'\n');}
  assert.equal(await db.order.count(),ordersBefore);assert.equal(await db.review.count(),reviewsBefore);
  writeFileSync('prisma/truckload-marketing-copy.json',JSON.stringify({version:1,products:prepared.map(({id,externalSku,intro,originalHash,group})=>({id,externalSku,intro,originalHash,group}))},null,2)+'\n');
  const result={updatedAt:new Date().toISOString(),products:rows.length,descriptionsUpdated:pending.length,originalDescriptionsPreserved:true,otherProductFieldsUnchanged:true,ordersUnchanged:true,reviewsUnchanged:true,backup};
  writeFileSync('docs/TRUCKLOAD-COPY-RESULT.json',JSON.stringify(result,null,2)+'\n');console.log(JSON.stringify(result));
}
main().catch(e=>{console.error(e.message);process.exitCode=1;}).finally(()=>db.$disconnect());
