/** Local HTTP test of every selected detail page and actual cart → checkout forms. Never places an order. */
import assert from 'node:assert/strict';
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
import {load} from 'cheerio';
import {db} from '../src/lib/db';
import {displayImage} from '../src/lib/mediaUrls';
import {cleanProductPhotos} from '../src/lib/product-photos';

const base=process.argv[2]||'http://127.0.0.1:3112';
assert.ok(['localhost','127.0.0.1'].includes(new URL(base).hostname),'Local verification only');
const jar=new Map<string,string>([['pp_locale','en']]);let stage='preflight';let testGuestId:string|undefined;
const report:{pages:number;images:number;checkoutTests:string[];quoteTests:number;retiredRedirect?:number}={pages:0,images:0,checkoutTests:[],quoteTests:0};
async function request(path:string,init:RequestInit={},cookies=false){
  const headers=new Headers(init.headers);headers.set('accept-language','en');headers.set('x-forwarded-proto','https');
  if(cookies)headers.set('cookie',[...jar].map(([k,v])=>`${k}=${v}`).join('; '));
  if(init.method==='POST')headers.set('origin',new URL(base).origin);
  const r=await fetch(new URL(path,base),{...init,headers,redirect:'manual',signal:AbortSignal.timeout(120000)});
  if(cookies)for(const cookie of r.headers.getSetCookie()){const [pair]=cookie.split(';');const i=pair.indexOf('=');jar.set(pair.slice(0,i),pair.slice(i+1));}
  return r;
}
async function main(){
  const selection=JSON.parse(readFileSync('prisma/catalog-selection.json','utf8'));const selling=JSON.parse(readFileSync('prisma/truckload-selling-prices.json','utf8'));
  const rows=await db.lot.findMany({where:{externalSku:{in:selection.externalSkus}},orderBy:{slug:'asc'}});assert.equal(rows.length,selection.externalSkus.length);
  const beforeOrders=await db.order.count();
  const retiredPaths=JSON.parse(readFileSync('src/content/retired-product-paths.json','utf8'));const retiredSlug=Object.keys(retiredPaths).find(slug=>!rows.some(p=>p.slug===slug))!;const retired=await request(`/lots/${retiredSlug}`);assert.equal(retired.status,308);assert.ok(retired.headers.get('location')?.endsWith(retiredPaths[retiredSlug]));await retired.text();report.retiredRedirect=retired.status;
  for(const path of process.argv.includes('--skip-preflight')?[]:['/','/lots','/truckloads','/c/appliances']){stage=path;const r=await request(path);assert.equal(r.status,200,path);const html=await r.text();assert.ok(!html.includes('Application error: a server-side exception'));}
  const requested=process.argv.includes('--requested');
  const expansion=requested?JSON.parse(readFileSync('docs/REQUESTED-SUPPLIER-IMPORT.json','utf8')):process.argv.includes('--expansion')?JSON.parse(readFileSync('docs/CATALOG-EXPANSION-RESULT.json','utf8')):null;
  const newIds=new Set(expansion?.products.map((p:any)=>p.id)||[]);
  const representative=process.argv.includes('--representative');
  const representativeIds=new Set([rows.find(p=>newIds.has(p.id)&&p.externalSku?.startsWith('TLD-TL-')&&p.status==='ACTIVE')?.id,rows.find(p=>p.externalSku?.startsWith('TLD-PL-'))?.id,rows.find(p=>newIds.has(p.id)&&p.status==='SOLD_OUT')?.id,rows.find(p=>p.externalSku==='TLL-TL-EWHW3')?.id]);
  const testedRows=requested?rows.filter(p=>(representative?representativeIds.has(p.id):newIds.has(p.id))||p.externalSku==='TLL-TL-TGTMCL9'||p.id===rows.find(r=>r.status==='QUOTE_ONLY')?.id):expansion?rows.filter(p=>newIds.has(p.id)||p.externalSku==='TLL-TL-ELCTK1'||p.id===rows.find(r=>r.externalSku?.startsWith('REMEX-'))?.id||p.id===rows.find(r=>r.status==='QUOTE_ONLY')?.id):rows;
  for(const p of testedRows){
    stage=`detail ${p.slug}`;
    const r=await request(`/lots/${p.slug}`);assert.equal(r.status,200,p.slug);const html=await r.text();const $=load(html);assert.ok($('h1').text().includes(p.title),`Missing detail title: ${p.slug}`);
    const feedback=$('[data-sample-reviews]');if(!requested&&feedback.length){assert.ok(feedback.text().includes('Customer reviews'));assert.ok(feedback.text().includes('Sample review'));assert.equal(feedback.find('a').length,0);assert.ok(!feedback.text().includes('Not rated'));}
    if(requested){assert.equal($('#overview p').first().text(),p.description,`Incomplete description: ${p.slug}`);assert.ok($('link[rel="canonical"]').attr('href')?.includes(`/lots/${p.slug}`),'Keep this store canonical URL');}
    const gallery=cleanProductPhotos(p.images);assert.ok(gallery.length);
    for(const image of gallery)assert.ok(html.includes(displayImage(image,160)),`Gallery photo omitted: ${p.slug}`);
    assert.ok(!html.includes('This imported listing is a draft pending review'));
    if(p.status==='QUOTE_ONLY'){assert.ok($.root().text().includes('Contact for price'));assert.ok(!$('button[name="intent"]').length,'Quote-only lot has a checkout form');assert.ok($('a').filter((i,e)=>$(e).text().includes('Request a quote')).length);report.quoteTests++;}
    else if(p.status==='ACTIVE'&&p.available>0)assert.ok($('input[name="lotId"]').filter((i,e)=>$(e).attr('value')===p.id).length,`No purchase form: ${p.slug}`);
    else assert.ok(!$('form').filter((i,e)=>$(e).find('input[name="lotId"]').filter((j,input)=>$(input).attr('value')===p.id).length>0&&$(e).find('button[name="intent"]').length>0).length,`Unavailable lot has a purchase form: ${p.slug}`);
    report.pages++;
  }
  console.log(JSON.stringify({detailPagesPassed:report.pages,quotePagesPassed:report.quoteTests}));
  const assets=[...new Set(testedRows.flatMap(p=>p.images.split('\n').filter(Boolean)))];
  for(let i=0;i<assets.length;i+=8)await Promise.all(assets.slice(i,i+8).map(async image=>{const r=await request(displayImage(image,960),{method:'HEAD'});assert.equal(r.status,200,image);assert.ok(r.headers.get('content-type')?.startsWith('image/'));report.images++;}));
  const samples=(requested?[testedRows.find(p=>newIds.has(p.id)&&p.externalSku?.startsWith('TLD-TL-')&&p.status==='ACTIVE'),testedRows.find(p=>p.externalSku?.startsWith('TLD-PL-')),testedRows.find(p=>p.externalSku==='TLL-TL-EWHW3')]:expansion?[rows.find(p=>p.externalSku==='SELECT-TL-8785399808276'),rows.find(p=>p.externalSku==='L4S-TL-8'),testedRows.find(p=>newIds.has(p.id)&&p.externalSku?.startsWith('TLL-'))]:[rows.find(p=>p.externalSku?.startsWith('SELECT-')&&p.status==='ACTIVE'),rows.find(p=>p.externalSku?.startsWith('SCANDI-')&&p.status==='ACTIVE'),rows.find(p=>p.externalSku==='SSW-TL-518')]).filter((p):p is NonNullable<typeof p>=>!!p);
  for(const p of samples){
    stage=`checkout ${p.slug}`;const r=await request(`/lots/${p.slug}`,{},true);assert.equal(r.status,200);const $=load(await r.text());const form=$('form').filter((i,e)=>$(e).find(`input[name="lotId"][value="${p.id}"]`).length>0&&$(e).find('button[name="intent"]').length>0).first();assert.ok(form.length);
    const fields=new FormData();form.find('input[name]').each((i,e)=>{fields.append($(e).attr('name')!,$(e).attr('value')||'');});fields.set('intent','buy');fields.set('quantity','1');
    assert.ok([...fields.keys()].some(k=>k.startsWith('$ACTION')));
    const add=await request(`/lots/${p.slug}`,{method:'POST',body:fields},true);assert.ok([303,307].includes(add.status),`Buy now returned ${add.status}`);await add.text();
    testGuestId=jar.get('pp_guest')?.split('.')[0];assert.ok(testGuestId);
    const guest=await db.user.findUniqueOrThrow({where:{id:testGuestId}});assert.equal(guest.role,'GUEST');assert.ok(guest.email.endsWith('@guest.invalid'));
    const item=await db.cartItem.findUniqueOrThrow({where:{userId_lotId:{userId:testGuestId,lotId:p.id}}});assert.equal(item.quantity,1);
    const checkout=await request('/checkout',{},true);assert.equal(checkout.status,200,'Checkout did not render');const html=await checkout.text();const text=load(html).root().text();assert.ok(text.includes(p.title));assert.ok(text.includes('Zelle')&&text.includes('Chime'));assert.ok(html.includes('wa.me/'));
    assert.equal((await db.lot.findUniqueOrThrow({where:{id:p.id}})).available,p.available,'Cart test changed inventory');
    report.checkoutTests.push(p.slug);await db.cartItem.deleteMany({where:{userId:testGuestId}});
  }
  assert.equal(await db.order.count(),beforeOrders,'No order may be created');
  mkdirSync('tmp/storefront-rollout',{recursive:true});writeFileSync(requested?'docs/REQUESTED-SUPPLIER-VERIFICATION.json':'tmp/storefront-rollout/http-verification.json',JSON.stringify({...report,checkedAt:new Date().toISOString(),ordersCreated:0},null,2)+'\n');
  console.log(JSON.stringify({...report,ordersCreated:0}));
}
main().catch(e=>{console.error(`Storefront verification failed (${stage}): ${e.message}`);process.exitCode=1;}).finally(async()=>{
  const id=testGuestId||jar.get('pp_guest')?.split('.')[0];
  if(id){const u=await db.user.findUnique({where:{id},select:{role:true,email:true,_count:{select:{orders:true}}}});if(u?.role==='GUEST'&&u.email.endsWith('@guest.invalid')&&u._count.orders===0){await db.cartItem.deleteMany({where:{userId:id}});await db.user.delete({where:{id}});}}
  await db.$disconnect();
});
