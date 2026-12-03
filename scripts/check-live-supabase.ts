import assert from 'node:assert/strict';
import { db } from '../src/lib/db';

// Local preview only. Credentials/cookies stay in memory; no order, registration, reset link or email is created.
const base = process.argv[2] || 'http://localhost:3107';
assert.ok(['localhost','127.0.0.1','[::1]'].includes(new URL(base).hostname),'Only local previews may receive setup credentials');
const cookieJar = new Map<string,string>([['pp_locale','en']]);
let stage = 'database preflight';
const decode = (value:string) => value.replace(/&#x([a-f\d]+);/gi,(_,n)=>String.fromCodePoint(parseInt(n,16))).replace(/&#(\d+);/g,(_,n)=>String.fromCodePoint(Number(n))).replace(/&quot;|&amp;|&lt;|&gt;|&#x27;/g,entity=>({'&quot;':'"','&amp;':'&','&lt;':'<','&gt;':'>','&#x27;':"'"}[entity]!));
const attrs = (tag:string) => Object.fromEntries([...tag.matchAll(/([\w:$-]+)=(?:"([^"]*)"|'([^']*)')/g)].map(match=>[match[1],decode(match[2]??match[3])]));
function form(html:string,field:string) {
  const match = [...html.matchAll(/<form\b[^>]*>([\s\S]*?)<\/form>/gi)].find(entry=>new RegExp(`name=["']${field}["']`).test(entry[1]) && (field!=='lotId' || /name=["']intent["']/.test(entry[1])));
  assert.ok(match,`Expected form is missing: ${field}`);
  const fd = new FormData();
  for(const input of match[1].matchAll(/<input\b[^>]*>/gi)) { const a=attrs(input[0]);if(a.name)fd.append(a.name,a.value||''); }
  assert.ok([...fd.keys()].some(key=>key.startsWith('$ACTION')),'Server-action metadata is missing');
  return fd;
}
async function request(path:string,options:RequestInit={}) {
  const headers = new Headers(options.headers);
  headers.set('cookie',[...cookieJar].map(([key,value])=>`${key}=${value}`).join('; '));
  headers.set('x-forwarded-proto','https');headers.set('accept-language','en');
  if(options.method==='POST')headers.set('origin',new URL(base).origin);
  const response=await fetch(new URL(path,base),{...options,headers,redirect:'manual',signal:AbortSignal.timeout(60000)});
  for(const cookie of response.headers.getSetCookie()){const first=cookie.split(';')[0];const at=first.indexOf('=');const key=first.slice(0,at),value=first.slice(at+1);if(value)cookieJar.set(key,value);else cookieJar.delete(key);}
  return response;
}
async function main() {
  const email=process.env.FRESH_ADMIN_EMAIL?.trim().toLowerCase(),password=process.env.FRESH_ADMIN_PASSWORD;
  assert.ok(email&&password,'Setup credentials are required locally for this test');
  const admin=await db.user.findUnique({where:{email},select:{id:true,role:true}});
  assert.ok(admin?.role==='ADMIN','Expected new admin account is missing');
  const lot=await db.lot.findFirst({where:{status:'ACTIVE',available:{gt:0},priceCents:{gt:0}},orderBy:{priceCents:'desc'},select:{id:true,slug:true,available:true}});
  assert.ok(lot,'No available product to test');
  const originalCart=await db.cartItem.findUnique({where:{userId_lotId:{userId:admin.id,lotId:lot.id}}});
  assert.ok(!originalCart,'Preserving an existing cart; use a clean test cart');
  let testCartMayExist=false;
  try {
    stage='anonymous admin access';
    const denied=await request('/dashboard');assert.equal(denied.status,404,'Anonymous admin access must be denied');await denied.text();
    stage='login form';
    const login=await request('/login?next=%2Fdashboard');assert.equal(login.status,200);
    const fields=form(await login.text(),'email');fields.set('email',email);fields.set('password',password);fields.set('next','/dashboard');
    stage='sign-in submission';
    const signedIn=await request('/login?next=%2Fdashboard',{method:'POST',body:fields});
    assert.ok([303,307].includes(signedIn.status),'Sign-in did not redirect');
    assert.ok(cookieJar.has('pp_session'),'Sign-in did not create the session cookie');await signedIn.text();
    console.log('Live admin sign-in passed with the saved credentials.');
    for(const path of ['/dashboard','/dashboard/lots','/dashboard/site/business']) {
      stage=`authenticated page ${path}`;
      const response=await request(path);assert.equal(response.status,200,`Authenticated page failed: ${path}`);await response.text();
    }
    console.log('Authenticated admin overview, inventory and business settings passed.');
    stage='product page';
    const product=await request(`/lots/${lot.slug}`);assert.equal(product.status,200);
    const cartForm=form(await product.text(),'lotId');cartForm.set('lotId',lot.id);cartForm.set('quantity','1');cartForm.set('intent','buy');
    stage='add to cart';testCartMayExist=true;
    const added=await request(`/lots/${lot.slug}`,{method:'POST',body:cartForm});
    assert.ok([303,307].includes(added.status),'Add-to-cart did not redirect');await added.text();
    const cart=await db.cartItem.findUnique({where:{userId_lotId:{userId:admin.id,lotId:lot.id}}});
    assert.ok(cart?.quantity===1,'Add-to-cart did not save the test item');
    stage='checkout';
    const checkout=await request('/checkout');assert.equal(checkout.status,200,'Checkout did not render');
    const checkoutHtml=await checkout.text();
    assert.ok(checkoutHtml.includes('Zelle')&&checkoutHtml.includes('Chime'),'Checkout payment options did not render');
    assert.ok(checkoutHtml.includes('wa.me/'),'Checkout WhatsApp ordering link is missing');
    assert.ok((await db.lot.findUniqueOrThrow({where:{id:lot.id},select:{available:true}})).available===lot.available,'Cart test changed stock');
    assert.equal(await db.order.count(),0,'A test order must not be created');
    console.log('Live product → cart → checkout passed, including Zelle, Chime and WhatsApp. No order or email was created.');
  } finally {
    if(testCartMayExist)await db.cartItem.deleteMany({where:{userId:admin.id,lotId:lot.id}});
    cookieJar.clear();
  }
}
main().catch(error=>{console.error(`Local live-flow verification failed at ${stage}.`,error?.name==='AssertionError'?error.message:(error?.code||error?.name||'Unknown failure'));process.exitCode=1;}).finally(()=>db.$disconnect());
