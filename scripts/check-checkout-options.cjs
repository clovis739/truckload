const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');
require('tsx/cjs');
const settings = require('../src/lib/settings-schema.ts');
const { upgradeCheckoutSettings } = require('../src/lib/checkout-settings.ts');
const { whatsappOrderHref } = require('../src/lib/whatsapp-order.ts');
const { currentCommerceCopy } = require('../src/lib/commerce-copy.ts');

const { DEFAULTS, checkoutSettingsSchema } = settings;
assert.deepEqual(DEFAULTS.checkout.paymentMethods.map(method => method.id), ['ZELLE', 'CHIME']);
const old = { ...DEFAULTS.checkout, paymentMethodsVersion: undefined, paymentMethods: [
  { ...DEFAULTS.checkout.paymentMethods[0], enabled:false, instructions:'Saved recipient details' },
  ...['CARD','WIRE','APPLE_PAY','NET30'].map(id => ({ ...DEFAULTS.checkout.paymentMethods[0], id, name:id })),
] };
const upgraded = checkoutSettingsSchema.parse(upgradeCheckoutSettings(old));
assert.deepEqual(upgraded.paymentMethods.map(method => method.id), ['ZELLE','CHIME']);
assert.ok(upgraded.paymentMethods.every(method => method.enabled));
assert.equal(upgraded.paymentMethods[0].instructions, 'Saved recipient details');
const custom = { ...DEFAULTS.checkout.paymentMethods[1], id:'CUSTOM', name:'Custom payment' };
const edited = checkoutSettingsSchema.parse({ ...upgraded, paymentMethods:[{...upgraded.paymentMethods[0],enabled:false}, custom] });
assert.deepEqual(upgradeCheckoutSettings(edited), edited);

const items = [{ title:'Beauty & Home + Bundle', slug:'beauty-home', quantity:3, unitCents:12500 }];
const href = new URL(whatsappOrderHref('+1 (614) 648-3149', items, 'https://shop.example/'));
assert.equal(href.origin + href.pathname, 'https://wa.me/16146483149');
const message = href.searchParams.get('text');
assert.ok(message.includes('3 × Beauty & Home + Bundle'));
assert.ok(message.includes('$375.00'));
assert.ok(message.includes('https://shop.example/lots/beauty-home'));
assert.ok(message.includes('confirm availability'));
assert.ok(new URL(whatsappOrderHref('+16146483149', [], 'https://shop.example', 'es')).searchParams.get('text').includes('hacer un pedido'));
assert.equal(whatsappOrderHref(undefined, items, 'https://shop.example'), null);
assert.equal(whatsappOrderHref('not-a-phone', items, 'https://shop.example'), null);
assert.equal(whatsappOrderHref('12', items, 'https://shop.example'), null);
const oldHelp = { title:'Payment options and Net 30 terms', body:['Card — charged when we confirm your order.'], updatedAt:new Date() };
const current = currentCommerceCopy(oldHelp);
assert.equal(current.title, 'Payment options');
assert.ok(current.body[0].startsWith('Zelle'));
assert.equal(current.updatedAt, oldHelp.updatedAt);

// Exercise the real admin save action with an isolated settings store. No live writes.
let allowed = true;
let saved;
const stubs = {
  'next/navigation': { redirect() { throw Error('Unexpected redirect'); } },
  '@/lib/public-cache': { revalidatePath() {} }, zod: require('zod'),
  '@/lib/auth': { requireStaff: async permission => { assert.equal(permission,'site'); if(!allowed) throw Error('Access denied'); return {user:{id:'fixture-admin'}}; } },
  '@/lib/audit': { logAudit: async () => {} }, '@/lib/db': {db:{}},
  '@/lib/settings': { ...settings, getStoredSettings: async()=>DEFAULTS, saveSetting: async(key,value)=>{assert.equal(key,'checkout');saved=value;return {ok:true};} },
  '@/components/admin/flashUrl': {},
};
const actionModule = {exports:{}};
const source = fs.readFileSync(require.resolve('../src/app/actions/site.ts'),'utf8');
const compiled = ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText;
vm.runInNewContext(compiled, { exports:actionModule.exports, module:actionModule, FormData, Date, require(name) {
  if(!(name in stubs)) throw Error(`Unexpected dependency ${name}`);
  return stubs[name];
} });
const payload = value => { const data=new FormData();data.set('payload',JSON.stringify(value));return data; };
async function main() {
  const { saveCheckout } = actionModule.exports;
  assert.equal((await saveCheckout(undefined,payload(upgraded))).ok,'Checkout saved');
  assert.deepEqual(Array.from(saved.paymentMethods, method=>method.id),['ZELLE','CHIME']);
  assert.equal((await saveCheckout(undefined,payload(edited))).ok,'Checkout saved');
  assert.equal(saved.paymentMethods[1].id,'CUSTOM');
  assert.equal(saved.paymentMethodsVersion,2);
  assert.ok((await saveCheckout(undefined,payload({...edited,paymentMethods:[custom,custom]}))).error);
  assert.ok((await saveCheckout(undefined,payload({...edited,paymentMethods:[{...custom,enabled:false}]}))).error);
  allowed=false;
  await assert.rejects(saveCheckout(undefined,payload(upgraded)), /Access denied/);
  console.log('Passed: Zelle/Chime defaults, saved-method upgrade, retained instructions, later admin additions, save validation and permissions, English/Spanish WhatsApp messages, quantities, totals, product URLs, and retired help copy. No orders, messages, or live settings were changed.');
}
main().catch(error=>{console.error(error);process.exitCode=1;});
