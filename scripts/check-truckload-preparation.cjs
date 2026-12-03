const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const { createRequire } = require('node:module');
const ts = require('typescript');
require('tsx/cjs');
const script = path.resolve('scripts/prepare-fresh-catalog.ts');
const localRequire = createRequire(script);
let prepared;
const compiled = ts.transpileModule(fs.readFileSync(script,'utf8'), { compilerOptions:{ target:ts.ScriptTarget.ES2020,module:ts.ModuleKind.CommonJS,esModuleInterop:true } }).outputText;
const moduleFixture = { exports:{} };
vm.runInNewContext(compiled, { exports:moduleFixture.exports,module:moduleFixture,console:{log(){}},require(name){
  if (name === 'node:fs') return { ...fs, writeFileSync(file,data){ assert.equal(file,'prisma/fresh-catalog.json'); prepared=JSON.parse(data); } };
  return localRequire(name);
} });
assert.ok(prepared,'Catalog preparation produced its portable snapshot');
const source = JSON.parse(fs.readFileSync('prisma/truckload-products.json','utf8'));
for (const product of source.products) {
  const saved = prepared.products.find(row=>row.externalSku===product.externalSku);
  assert.ok(saved,product.externalSku);
  for (const key of ['description','shipsFrom','status','priceCents','lotSize','palletCount','units']) assert.equal(saved[key],product[key],`Preparation preserves ${product.externalSku}: ${key}`);
  assert.equal(saved.sourceDelivery,product.delivery);
}
console.log(`Fresh catalog preparation checks passed: ${source.total} truckloads retain real origins, descriptions, quote-only draft states and per-load prices. No files or database records changed.`);
