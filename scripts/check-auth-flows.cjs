const assert=require('node:assert/strict');
const fs=require('node:fs');
const vm=require('node:vm');
const ts=require('typescript');
require('tsx/cjs');
const bcrypt=require('bcryptjs');
const session=require('../src/lib/session.ts');
const {passwordInput}=require('../src/lib/password-policy.ts');
const passwordReset=require('../src/lib/password-reset.ts');
const {makeT}=require('../src/i18n/config.ts');
process.env.AUTH_SECRET='auth-flow-fixture-secret-only-not-production';
process.env.APP_URL='https://shop.example.test';

class Redirect extends Error { constructor(path){super('Fixture redirect');this.path=path;} }
const navigation={redirect:path=>{throw new Redirect(path);},notFound:()=>{throw Error('Fixture 404');},forbidden:()=>{throw Error('Fixture 403');}};
const cookieValues=new Map();
const jar={get:key=>cookieValues.has(key)?{value:cookieValues.get(key)}:undefined,set:(key,value)=>cookieValues.set(key,value),delete:key=>cookieValues.delete(key)};
let users=[];
let resets=[];
let mail=[];
let welcomes=[];
let rateAllowed=true;
let emailEnabled=true;
let failMail=false;
let failUpdate=false;
let locale='en';
let actor={id:'owner',role:'ADMIN'};
let transactionQueue=Promise.resolve();
const whereUser=where=>users.find(user=>where.id?user.id===where.id:user.email===where.email)??null;
const resetMatches=(row,where)=>
  (!where.token||row.token===where.token)&&(!where.userId||row.userId===where.userId)&&
  (where.usedAt!==null||row.usedAt===null)&&(!where.expiresAt?.gt||row.expiresAt>where.expiresAt.gt);
const db={
  user:{
    findUnique:async({where})=>whereUser(where),
    create:async({data})=>{if(whereUser({email:data.email}))throw Object.assign(Error('Duplicate'),{code:'P2002'});const user={id:'user-'+users.length,...data};users.push(user);return user;},
    update:async({where,data})=>{if(failUpdate)throw Error('Fixture write failure');const user=whereUser(where);assert.ok(user);Object.assign(user,data);return user;},
  },
  passwordReset:{
    create:async({data})=>{const row={usedAt:null,...data};resets.push(row);return row;},
    findUnique:async({where})=>resets.find(row=>row.token===where.token)??null,
    updateMany:async({where,data})=>{const matches=resets.filter(row=>resetMatches(row,where));for(const row of matches)Object.assign(row,data);return{count:matches.length};},
  },
  $transaction:input=>{
    if(Array.isArray(input))return Promise.all(input);
    const work=transactionQueue.then(async()=>{const before=structuredClone({users,resets});try{return await input(db);}catch(error){users=before.users;resets=before.resets;throw error;}});
    transactionQueue=work.catch(()=>{});return work;
  },
};
const i18n={getI18n:async()=>({locale,t:makeT(null),lh:path=>locale==='es'?'/es'+path:path})};
const common={
  'server-only':{},'bcryptjs':bcrypt,'zod':require('zod'),'node:crypto':require('node:crypto'),
  'next/headers':{cookies:async()=>jar},'next/navigation':navigation,'next/cache':{revalidatePath(){}},
  '@/lib/db':{db},'./db':{db},'@/lib/session':session,'./session':session,
  '@/lib/password-policy':{passwordInput},'@/lib/password-reset':passwordReset,
  '@/lib/rateLimit':{LIMITS:{passwordReset:{max:3,windowMs:900000},login:{max:8,windowMs:600000},register:{max:5,windowMs:3600000}},clientIp:async()=>'fixture',rateLimit:()=>rateAllowed?{ok:true}:{ok:false,message:'Fixture rate limit'}},
  '@/lib/user-locale':{rememberRequestLocale:async()=>{}},
  '@/lib/status-email':{sendWelcomeEmail:async user=>welcomes.push(user.id)},
  '@/lib/referrals':{newReferralCode:async()=> 'fixture-code',findReferrer:async()=>null},
  '@/lib/email':{emailConfigured:()=>emailEnabled,sendEmail:async message=>{if(failMail)throw Error('Fixture mail failure');mail.push(message);return'fixture-mail-id';}},
  '@/lib/email-layout':require('../src/lib/email-layout.ts'),
  '@/i18n/server':i18n,'react':{cache:fn=>fn},'./permissions':require('../src/lib/permissions.ts'),'@/lib/permissions':require('../src/lib/permissions.ts'),
  '@/lib/site-url':{requestSiteUrl:async()=>process.env.APP_URL},'@/lib/audit':{logAudit:async()=>{}},
};
function load(file,stubs={}){
  const module={exports:{}};
  const compiled=ts.transpileModule(fs.readFileSync(require.resolve(file),'utf8'),{compilerOptions:{target:ts.ScriptTarget.ES2020,module:ts.ModuleKind.CommonJS,esModuleInterop:true}}).outputText;
  vm.runInNewContext(compiled,{exports:module.exports,module,FormData,TextEncoder,URL,Date,console,process,require(name){if(name in stubs)return stubs[name];if(name in common)return common[name];throw Error('Unexpected dependency '+name);}});
  return module.exports;
}
const authLib=load('../src/lib/auth.ts');
common['@/lib/auth']={...authLib,requireStaff:async permission=>{assert.equal(permission,'customers');if(!actor)throw Error('Fixture denied');return{user:actor};}};
const auth=load('../src/app/actions/auth.ts');
const account=load('../src/app/actions/account.ts');
const customers=load('../src/app/actions/customers.ts');
const data=fields=>{const fd=new FormData();for(const[key,value]of Object.entries(fields))fd.set(key,value);return fd;};
async function redirected(promise,path){await assert.rejects(promise,error=>error instanceof Redirect&&error.path===path);}
async function requestReset(email='buyer@example.test'){
  const result=await account.requestPasswordReset(undefined,data({email}));
  assert.ok(result.ok);return result;
}
const tokenIn=message=>message.text.match(/\/reset-password\/([a-f0-9]{64})/)?.[1];

async function main(){
  assert.ok(!passwordInput.safeParse('short').success);
  assert.ok(!passwordInput.safeParse('x'.repeat(73)).success);
  assert.ok(!passwordInput.safeParse('é'.repeat(40)).success);
  await redirected(auth.register(undefined,data({name:'Buyer',businessName:'Fixture Store',email:'BUYER@example.test',password:'old-password',next:'/account'})),'/account');
  assert.equal(users.length,1);assert.equal(users[0].role,'BUYER');assert.equal(users[0].email,'buyer@example.test');
  assert.notEqual(users[0].passwordHash,'old-password');assert.ok(await bcrypt.compare('old-password',users[0].passwordHash));
  assert.equal(welcomes.length,1);assert.equal((await authLib.getCurrentUser()).id,users[0].id);
  const originalSession=cookieValues.get(session.SESSION_COOKIE);
  assert.equal((await session.verifySession(originalSession)).credentialTag,await session.passwordTag(users[0].passwordHash));
  assert.ok((await auth.register(undefined,data({name:'Buyer',businessName:'Fixture Store',email:'buyer@example.test',password:'old-password'}))).error);
  await redirected(auth.logout(),'/');assert.equal(await authLib.getCurrentUser(),null);
  assert.ok((await auth.login(undefined,data({email:'buyer@example.test',password:'wrong-password'}))).error);
  assert.ok((await auth.login(undefined,data({email:'unknown@example.test',password:'wrong-password'}))).error);
  rateAllowed=false;assert.ok((await auth.login(undefined,data({email:'buyer@example.test',password:'old-password'}))).error);rateAllowed=true;
  await redirected(auth.login(undefined,data({email:'buyer@example.test',password:'old-password',next:'/\\evil.example'})),'/');
  const known=await requestReset();const unknown=await requestReset('missing@example.test');assert.equal(known.ok,unknown.ok);
  assert.equal(mail.length,1);const token=tokenIn(mail[0]);assert.ok(token);assert.notEqual(resets[0].token,token);assert.equal(resets[0].token,passwordReset.resetTokenHash(token));
  assert.ok(resets[0].expiresAt>Date.now());assert.ok(mail[0].html.includes(token));
  emailEnabled=false;assert.ok((await account.requestPasswordReset(undefined,data({email:'buyer@example.test'}))).error);emailEnabled=true;
  failMail=true;assert.equal((await requestReset()).ok,known.ok);failMail=false;
  const redemption=await Promise.allSettled([
    account.resetPassword(undefined,data({token,password:'new-password-A'})),
    account.resetPassword(undefined,data({token,password:'new-password-B'})),
  ]);
  assert.equal(redemption.filter(result=>result.status==='rejected'&&result.reason instanceof Redirect).length,1);
  assert.equal(redemption.filter(result=>result.status==='fulfilled'&&result.value?.error).length,1);
  assert.ok(resets.every(row=>row.usedAt));
  cookieValues.set(session.SESSION_COOKIE,originalSession);assert.equal(await authLib.getCurrentUser(),null,'Old login is revoked by password reset');
  assert.ok((await account.resetPassword(undefined,data({token,password:'reused-password'}))).error);
  assert.ok((await account.resetPassword(undefined,data({token:'not-a-token',password:'another-password'}))).error);
  const winner=await bcrypt.compare('new-password-A',users[0].passwordHash)?'new-password-A':'new-password-B';
  await redirected(auth.login(undefined,data({email:'buyer@example.test',password:winner,next:'/account'})),'/account');
  await requestReset();const expired=tokenIn(mail.at(-1));resets.find(row=>row.token===passwordReset.resetTokenHash(expired)).expiresAt=new Date(Date.now()-1);
  assert.ok((await account.resetPassword(undefined,data({token:expired,password:'expiry-test-password'}))).error);
  await requestReset();const rollbackToken=tokenIn(mail.at(-1));failUpdate=true;
  await assert.rejects(account.resetPassword(undefined,data({token:rollbackToken,password:'rollback-password'})),/Fixture write failure/);failUpdate=false;
  assert.equal(resets.find(row=>row.token===passwordReset.resetTokenHash(rollbackToken)).usedAt,null,'Failed password write releases reset claim');
  await redirected(account.resetPassword(undefined,data({token:rollbackToken,password:'after-rollback-password'})),'/login?reset=1');
  await redirected(auth.login(undefined,data({email:'buyer@example.test',password:'after-rollback-password',next:'/account'})),'/account');
  const beforeChange=cookieValues.get(session.SESSION_COOKIE);await requestReset();
  assert.ok((await account.changePassword(undefined,data({current:'wrong-password',password:'change-password'}))).error);
  assert.ok((await account.changePassword(undefined,data({current:'after-rollback-password',password:'change-password'}))).ok);
  assert.ok(resets.every(row=>row.usedAt));cookieValues.set(session.SESSION_COOKIE,beforeChange);assert.equal(await authLib.getCurrentUser(),null);
  const adminLink=await customers.createResetLink(undefined,data({id:users[0].id}));assert.ok(adminLink.link);
  const adminToken=new URL(adminLink.link).pathname.split('/').pop();assert.ok(resets.some(row=>row.token===passwordReset.resetTokenHash(adminToken)));
  await redirected(account.resetPassword(undefined,data({token:adminToken,password:'admin-reset-password'})),'/login?reset=1');
  users.push({id:'staff-owner',name:'Owner',email:'owner@example.test',role:'ADMIN',passwordHash:users[0].passwordHash});
  actor={id:'manager',role:'MANAGER'};assert.ok((await customers.createResetLink(undefined,data({id:'staff-owner'}))).error);
  actor=null;await assert.rejects(customers.createResetLink(undefined,data({id:users[0].id})),/Fixture denied/);
  console.log('Authentication flows passed: registration, duplicate/email normalization, real bcrypt/JWT login, logout, redirect safety, rate limits, private reset responses, hashed tokens, email HTML, missing/failing mail, expiration, concurrent single-use reset, transaction rollback, session revocation, password changes, admin reset links and staff-account restrictions. No live accounts or emails were changed.');
}
main().catch(error=>{console.error(error);process.exitCode=1;});
