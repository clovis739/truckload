const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');
require('tsx/cjs');
const { inventoryScope, promotionScope } = require('../src/lib/admin-scope.ts');
const { isJaxInventory } = require('../src/lib/jax-inventory.ts');
const { isPaid } = require('../src/lib/commerce.ts');
const { withFlash } = require('../src/components/admin/flashUrl.ts');

class Redirect extends Error { constructor(path) { super('Fixture redirect'); this.path = path; } }
let role = 'ADMIN';
let order;
let writes = 0;
const events = [];
const db = { order: {
  findUnique: async () => order,
  update: async ({ data }) => { writes++; Object.assign(order, data); return order; },
} };
const stubs = {
  '@/lib/public-cache': { revalidatePath() {} },
  'next/navigation': { redirect(path) { throw new Redirect(path); } },
  zod: require('zod'), '@/lib/db': { db },
  '@/lib/auth': { requireStaff: async permission => {
    assert.equal(permission, 'orders');
    if (!['ADMIN', 'MANAGER'].includes(role)) throw Error('Fixture forbidden');
    return { user: { id: 'fixture-staff', role } };
  } },
  '@/lib/audit': { logAudit: async () => {} },
  '@/components/admin/flashUrl': { withFlash },
  '@/lib/status-email': { notifyOrderEvent: async (id, event) => events.push(event) },
  '@/lib/commerce': { isPaid },
};
const moduleFixture = { exports: {} };
const compiled = ts.transpileModule(fs.readFileSync(require.resolve('../src/app/actions/orderAdmin.ts'), 'utf8'), {
  compilerOptions: { target: ts.ScriptTarget.ES2020, module: ts.ModuleKind.CommonJS, esModuleInterop: true },
}).outputText;
vm.runInNewContext(compiled, { exports: moduleFixture.exports, module: moduleFixture, FormData, Date,
  require(name) { if (name in stubs) return stubs[name]; throw Error('Unexpected dependency ' + name); },
});
const actions = moduleFixture.exports;
const fd = fields => { const data = new FormData(); data.set('id', 'fixture-order'); for (const [key, value] of Object.entries(fields || {})) data.set(key, value); return data; };
async function redirectResult(action, fields, expected) {
  await assert.rejects(action(fd(fields)), error => error instanceof Redirect && new URL(error.path, 'https://fixture.test').searchParams.get('flash') === expected);
}

async function main() {
  assert.deepEqual(inventoryScope('ADMIN', 'primary'), {});
  assert.deepEqual(inventoryScope('MANAGER', 'primary'), { sellerId: 'primary' });
  assert.deepEqual(promotionScope('ADMIN', 'primary'), {});
  assert.deepEqual(promotionScope('EDITOR', 'primary'), { OR: [{ sellerId: 'primary' }, { sellerId: null }] });
  for (const fixture of [{ externalSku: 'JAX-123' }, { slug: 'jax-pallet' }, { externalUrl: 'https://jaxwholesaleliquidation.com/p/1' }, { images: 'https://cdn.jaxwholesaleliquidation.com/image.jpg' }]) assert.ok(isJaxInventory(fixture));
  for (const fixture of [{ externalSku: 'REMEX-123' }, { externalUrl: 'https://remexliquidation.com/p/1' }, { externalUrl: 'https://jaxwholesaleliquidation.com.example.test/p/1' }]) assert.ok(!isJaxInventory(fixture));
  assert.ok(isJaxInventory({ id: 'legacy' }, new Set(['legacy'])));
  const snapshot = 'prisma/fresh-catalog.json';
  if (fs.existsSync(snapshot)) {
    const catalog = JSON.parse(fs.readFileSync(snapshot, 'utf8'));
    assert.ok(catalog.products.length > 0);
    assert.ok(catalog.products.every(product => !isJaxInventory(product)), 'Prepared deployment catalog excludes Jax');
  }
  order = { id: 'fixture-order', number: 'FIXTURE', status: 'PENDING', paymentMethod: 'ZELLE', deliveryMethod: 'FREIGHT', paidAt: null, totalCents: 10000, dueNowCents: 10000, amountPaidCents: 0 };
  await redirectResult(actions.markOrderShipped, { trackingNo: 'FIXTURE' }, 'Confirm the order before shipping it');
  assert.equal(writes, 0);
  await redirectResult(actions.confirmOrder, {}, 'Order confirmed');
  await redirectResult(actions.markOrderShipped, { trackingNo: 'FIXTURE' }, 'Record the payment before shipping this order');
  assert.equal(order.status, 'CONFIRMED'); assert.equal(writes, 1);
  order.paymentMethod = 'CARD'; assert.equal(isPaid(order), false, 'Method names cannot imply payment');
  await redirectResult(actions.markOrderShipped, { trackingNo: 'FIXTURE' }, 'Record the payment before shipping this order');
  order.paymentMethod = 'CHIME';
  await redirectResult(actions.markOrderPaid, {}, 'Payment recorded');
  assert.ok(order.paidAt); assert.equal(order.amountPaidCents, order.totalCents);
  await redirectResult(actions.markOrderShipped, {}, 'Enter the freight PRO / tracking number');
  await redirectResult(actions.markOrderShipped, { trackingNo: 'FIXTURE', carrier: 'Other' }, 'Marked as shipped');
  const shippedAt = order.shippedAt;
  await redirectResult(actions.markOrderShipped, { trackingNo: 'UPDATED' }, 'Tracking updated');
  assert.equal(order.shippedAt, shippedAt);
  await redirectResult(actions.markOrderDelivered, {}, 'Marked as delivered');
  assert.ok(order.deliveredAt); assert.deepEqual(events, ['shipped', 'tracking', 'delivered']);
  await redirectResult(actions.confirmOrder, {}, 'Only pending orders can be confirmed');
  await redirectResult(actions.adminCancelOrder, {}, "Shipped, delivered or cancelled orders can't be cancelled");
  const beforeDenied = writes; role = 'EDITOR';
  await assert.rejects(actions.markOrderPaid(fd()), /Fixture forbidden/); assert.equal(writes, beforeDenied);
  console.log('Admin workflow checks passed: owner/store scopes, Jax provenance and deployment catalog, payment recording, paid-before-shipping, tracking requirements, state transitions, notification triggers, and forbidden staff actions. No live orders or messages changed.');
}
main().catch(error => { console.error(error); process.exitCode = 1; });
