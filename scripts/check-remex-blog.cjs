const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');
require('tsx/cjs');
const { REMEX_POSTS } = require('../src/content/remex-blog.ts');
const { codeContent } = require('../src/lib/content-model.ts');
const { PHOTOS, BLOG_PHOTOS } = require('../src/content/photos.ts');

let rows = [];
const table = {
  count: async ({ where }) => rows.filter(row => row.type === where.type).length,
  findMany: async ({ where }) => rows.filter(row => row.type === where.type && (!where.status || row.status === where.status)),
  findUnique: async ({ where }) => rows.find(row => row.slug === where.type_slug.slug && row.type === where.type_slug.type && (!where.status || row.status === where.status)) ?? null,
};
const identity = x => x;
const model = require('../src/lib/content-model.ts');
const moduleMock = { exports: {} };
const stubs = {
  'server-only': {}, react: { cache: identity },
  './return-policy': { currentReturnCopy: identity }, './shipping-copy': { currentShippingCopy: identity },
  './commerce-copy': require('../src/lib/commerce-copy.ts'),
  './public-cache': { cachedPublic: identity, revalidatePath() {} }, './db': { db: { contentEntry: table } },
  '../content/remex-blog': { REMEX_POSTS }, './audit': {},
  './settings-schema': { DEFAULT_BRAND: 'Store', rebrandDeep: identity },
  './content-model': model, './brand': { getBrand: async () => 'Store' },
  '@/i18n/server': { getI18n: async () => ({ locale: 'en' }) },
};
const source = fs.readFileSync(require.resolve('../src/lib/content.ts'), 'utf8');
const compiled = ts.transpileModule(source, { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2020 } }).outputText;
vm.runInNewContext(compiled, { exports: moduleMock.exports, module: moduleMock, require(name) {
  if (!(name in stubs)) throw Error(`Unexpected dependency ${name}`);
  return stubs[name];
}});
const api = moduleMock.exports;

async function main() {
  const N = REMEX_POSTS.length;
  assert.equal(N, 64);
  assert.equal(new Set(REMEX_POSTS.map(p => p.slug)).size, N);
  for (const post of REMEX_POSTS) {
    assert.match(post.date, /^\d{4}-\d{2}-\d{2}$/);
    assert.ok(post.category && post.excerpt);
    assert.ok(PHOTOS[BLOG_PHOTOS[post.slug]], `Missing cover ${post.slug}`);
    assert.doesNotMatch(JSON.stringify(post), /remex/i, `Third-party name in ${post.slug}`);
  }
  assert.equal((await api.getPublishedPosts()).filter(p => REMEX_POSTS.some(r => r.slug === p.slug)).length, N);
  const first = codeContent('POST').find(p => p.slug === REMEX_POSTS[0].slug);
  const row = { ...model.articleToRowData(first), id:'edited', updatedAt:new Date(), status:'PUBLISHED', title:'Edited summary' };
  rows = [row];
  assert.equal((await api.getPost(first.slug)).title, 'Edited summary');
  assert.equal((await api.getPublishedPosts()).length, N);
  assert.equal((await api.getPublishedPosts()).filter(p => p.slug === first.slug).length, 1);
  row.status = 'DRAFT';
  assert.equal(await api.getPost(first.slug), null);
  assert.equal((await api.getPost(first.slug, {preview:true})).status, 'DRAFT');
  assert.equal((await api.getPublishedPosts()).length, N - 1);
  assert.equal((await api.listEntries('POST', {status:'DRAFT'})).length, 1);
  assert.equal((await api.listEntries('POST', {status:'ALL'})).length, N);
  const missing = REMEX_POSTS[1];
  assert.equal((await api.getPost(missing.slug)).slug, missing.slug);

  assert.equal(await api.getPost('nonexistent-article'), null);
  assert.equal((await api.getHelpArticles()).length, codeContent('HELP').length);
  console.log(`Passed: ${N} summaries, no third-party names, dates, covers, fallback and DB modes, edited/draft precedence, preview, and unrelated content.`);
}
main().catch(error => { console.error(error); process.exitCode = 1; });
