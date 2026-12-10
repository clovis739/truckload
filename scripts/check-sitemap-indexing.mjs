import assert from 'node:assert/strict';
import Module,{createRequire} from 'node:module';
const require=createRequire(import.meta.url),original=Module._load;
const {isSitemapPath}=require('../src/lib/sitemap-policy.ts');
const nextConfig=require('../next.config.ts').default;
for(const {source}of await nextConfig.redirects()){
 const example=source.replace(/:path\*/g,'retired/example').replace(/:slug/g,'retired-example');
 assert.equal(isSitemapPath(example),false,`Configured redirect source must not enter sitemap: ${example}`);
}
for(const path of ['/cart','/checkout','/account/favorites','/dashboard','/admin','/login','/register','/forgot-password','/reset-password/token','/search','/reports','/maintenance','/offline','/api/orders','/lots?a=b','/lots#filter','/es/lots/product','/google-verification.html','//other.com','/sell','/es/sellers/old-store','/auctions','/Homepage','/blog/remex-old-post','/help/how-bidding-works'])assert.equal(isSitemapPath(path),false,path);
for(const path of ['/','/es','/lots','/es/lots','/lots/product','/c/apparel','/es/c/apparel','/blog/article','/legal/privacy','/help/cancel-or-change'])assert.equal(isSitemapPath(path),true,path);
assert.equal(isSitemapPath('/help/retracting-a-bid'),false);
const recent=new Date(),old=new Date(Date.now()-90*86400000);
const lot=(slug,status='ACTIVE',createdAt=recent)=>({id:slug,slug,status,createdAt,images:'/images/products/0123456789abcdef01234567.jpg',category:{slug:'populated'},orderItems:[]});
const content=(slug,noindex=false,category='Useful')=>({slug,title:slug,meta:{noindex},category});
const fixtures={
 '@/lib/db':{db:{lot:{findMany:async()=>[lot('available'),lot('quote','QUOTE_ONLY'),lot('recent-sale','SOLD_OUT'),lot('expired-sale','SOLD_OUT',old),lot('draft','DRAFT'),lot('retired-offer')],findFirst:async({where})=>where.lotSize==='CASE'||where.fixtureEmpty||where.AND?.some(value=>value.fixtureEmpty)?null:{createdAt:recent}},category:{findMany:async()=>[{slug:'populated'},{slug:'empty'}]}}},
 '@/content/retired-product-paths.json':{'retired-offer':'/truckloads'},
 '@/lib/public-cache':{cachedPublic:fn=>fn},
 '@/lib/collections':{COLLECTIONS:[{slug:'populated',where:{}},{slug:'empty',where:{fixtureEmpty:true}}]},
 '@/lib/blog':{blogCategories:async()=>['Useful','Empty'],categorySlug:value=>value.toLowerCase()},
 '@/lib/content':{getPublishedPosts:async()=>[content('article'),content('noindex-post',true)],getHelpArticles:async()=>[content('help'),content('noindex-help',true)],getPublishedGuides:async()=>[content('guide'),content('noindex-guide',true)],getLegalPages:async()=>[content('policy'),content('noindex-policy',true)],getPublishedPages:async()=>[content('public'),content('secret',true),content('../login'),content('duplicate?preview=1')]},
 '@/lib/seo':{LATEST_ORDER_SELECT:{},SOLD_INDEX_DAYS:30,lotIndexable:p=>['ACTIVE','QUOTE_ONLY'].includes(p.status)||p.status==='SOLD_OUT'&&p.createdAt>=new Date(Date.now()-30*86400000)},
 '@/lib/site-url':{requestSiteUrl:async()=> 'https://example.com'},
};
Module._load=function(name,...args){if(Object.hasOwn(fixtures,name))return fixtures[name];if(name==='server-only')return {};return original.call(this,name,...args);};
try{
 const sitemap=require('../src/app/sitemap.ts').default;
 const entries=await sitemap(),urls=new Set(entries.map(row=>row.url));
 assert.equal(urls.size,entries.length);
 for(const path of ['/','/es','/lots/available','/lots/quote','/lots/recent-sale','/c/populated','/es/c/populated','/collections/populated','/es/collections/populated','/blog/article','/blog/category/useful','/help/help','/guides/guide','/legal/policy','/p/public'])assert.ok(urls.has('https://example.com'+path),path);
 for(const path of ['/case-packs','/es/case-packs','/c/empty','/es/c/empty','/collections/empty','/es/collections/empty','/lots/draft','/lots/expired-sale','/es/lots/available','/blog/noindex-post','/help/noindex-help','/guides/noindex-guide','/legal/noindex-policy','/p/secret','/blog/category/empty','/login'])assert.ok(!urls.has('https://example.com'+path),path);
 const product=entries.find(row=>row.url.endsWith('/lots/available'));assert.deepEqual(product.images,['https://example.com/images/products/0123456789abcdef01234567.jpg']);
 assert.ok(!urls.has('https://example.com/lots/retired-offer'),'Retired URL must not return to sitemap even if its product record exists');
 for(const row of entries){assert.ok(isSitemapPath(new URL(row.url).pathname));for(const href of Object.values(row.alternates?.languages||{}))assert.ok(urls.has(href),'Hreflang points at an excluded URL');}
 console.log('Sitemap indexing checks passed: populated pages retained; empty listings, noindex content, expired/draft products, private paths, filters and Spanish product duplicates excluded; local images and hreflang valid.');
}finally{Module._load=original;}
