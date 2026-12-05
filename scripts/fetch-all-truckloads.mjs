/** Capture all publicly listed truckloads from the six requested catalogs.
 * Source HTML/JSON is cached in tmp; portable products and original images are kept in the repo.
 * No supplier scripts are executed; no logins, forms, carts or private endpoints are used.
 * Run: node scripts/fetch-all-truckloads.mjs [--refresh]
 */
import { readFile, writeFile, mkdir, stat } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { load } from 'cheerio';
import sharp from 'sharp';
import { literalProductCatalog } from './supplier-static-data.mjs';

const ROOT = 'tmp/six-source-truckloads';
const refresh = process.argv.includes('--refresh');
const refreshPages = refresh || process.argv.includes('--refresh-pages');
const expand = process.argv.includes('--expand');
const errors = [], excluded = [], documents = [], products = [], sources = [];
const photoAlternates = new Map();
const hash = text => createHash('sha256').update(text).digest('hex').slice(0,24);
const unique = values => [...new Set(values.filter(Boolean))];
const clean = text => String(text || '').replace(/\u00a0/g,' ').replace(/[ \t]+/g,' ').trim();
const slugify = text => text.normalize('NFKD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'');
const money = text => { const m=String(text).match(/\$\s*([\d,]+(?:\.\d{1,2})?)/); return m ? Math.round(Number(m[1].replaceAll(',',''))*100) : 0; };
const exact = text => /^\d[\d,]*$/.test(clean(text)) ? Number(clean(text).replaceAll(',','')) : 0;
const palletCount = text => {
  // A range is not an exact physical pallet count (nor are "pallet spaces").
  if(/\d\s*[-–—/]\s*\d|\d\s+to\s+\d|pallet spaces/i.test(text))return 0;
  return Number(String(text).match(/\b(\d+)\s+pallets?\b/i)?.[1]||0);
};
const condition = text => /salvage/i.test(text) ? 'SALVAGE' : /return/i.test(text) && !/overstock|shelf|new/i.test(text) ? 'CUSTOMER_RETURN' : /new|overstock/i.test(text) && !/return|mixed/i.test(text) ? 'NEW' : /shelf.pull/i.test(text) && !/return/i.test(text) ? 'SHELF_PULL' : 'MIXED';
function textOf(html) {
  const $=load(html || '',null,false); $('script,style,noscript,iframe,form').remove();
  $('br').replaceWith('\n'); $('p,div,h1,h2,h3,h4,li,tr,dt,dd').each((i,e)=>{$(e).append('\n');});
  return $.root().text().split('\n').map(clean).filter(Boolean).join('\n');
}
function category(text) {
  for(const [re,slug] of [[/bicycle/, 'sports-outdoors'],[/shoe|footwear/, 'shoes'],[/apparel|clothing|undergarment/, 'apparel'],[/baby|toy/, 'toys-baby'],[/beauty|cosmetic|\bhba\b|health|personal care/, 'health-beauty'],[/grocery|beverage|\bfood\b|frito/, 'grocery-beverages'],[/appliance|refrigerator|\ba\/c\b/, 'appliances'],[/furniture|ashley/, 'furniture'],[/tool|hardware|home depot|lowe/, 'tools-hardware'],[/electronic|laptop|computer/, 'electronics'],[/rug|flooring|kitchen/, 'home-kitchen']]) if(re.test(text.toLowerCase()))return slug;
  return 'general-merchandise';
}
async function bytes(url, max=40*1024*1024) {
  for(let attempt=0;attempt<3;attempt++) {
    try {
      const r=await fetch(url,{signal:AbortSignal.timeout(60000),headers:{'User-Agent':'PrimeSourceCatalogImport/1.0'}});
      if(!r.ok)throw Error(`HTTP ${r.status}`);
      if(Number(r.headers.get('content-length'))>max)throw Error('Asset too large');
      const data=Buffer.from(await r.arrayBuffer());if(data.length>max)throw Error('Asset too large');return data;
    } catch(e) { if(attempt===2)throw Error(`${url}: ${e.message}`); }
  }
}
async function page(url) {
  const file=`${ROOT}/raw/${hash(url)}.txt`;
  if(!refreshPages)try{return await readFile(file,'utf8');}catch{}
  const body=(await bytes(url)).toString('utf8');await writeFile(file,body);return body;
}
async function batch(items, work, size=3) {
  for(let i=0;i<items.length;i+=size)await Promise.all(items.slice(i,i+size).map(async item=>{
    try { await work(item); } catch(e) { errors.push({item:typeof item==='string'?item:item.url||item.handle||item.title,error:e.message});console.error(e.message); }
  }));
}
function pairs($, selector) {
  const out={};$(selector).each((i,e)=>{
    const label=clean($(e).find('th,dt').first().text()).replace(/:$/,'');
    const value=clean($(e).find('td,dd').first().text());if(label&&value)out[label]=value;
  });return out;
}
function jsonProducts($) {
  const found=[];
  function walk(v) { if(!v||typeof v!=='object')return;if(v['@type']==='Product'||v['@type']?.includes?.('Product'))found.push(v);if(Array.isArray(v))v.forEach(walk);else Object.values(v).forEach(walk); }
  $('script[type="application/ld+json"]').each((i,e)=>{try{walk(JSON.parse($(e).text()));}catch{}});return found;
}
function build(data) {
  const existing=products.find(p=>p.externalSku===data.externalSku);
  if(existing){
    existing.photoUrls=unique([...existing.photoUrls,...data.photoUrls]);
    existing.alternateSourceUrls=unique([...(existing.alternateSourceUrls||[]),data.url]);
    excluded.push({supplier:data.supplier,url:data.url,title:data.title,reason:'Alternate URL for an already captured supplier product code'});
    return existing;
  }
  const p={...data,lotSize:'TRUCKLOAD',categorySlug:category(data.title),condition:condition(data.conditionText||data.sourceDescription),units:data.units||0,palletCount:data.palletCount||0,weightLbs:0,brand:data.brand||'',images:[],imageSources:[],missing:[]};
  p.priceCents=p.currency==='USD'&&p.priceBasis==='full truckload'?p.sourcePriceCents:0;
  p.available=0;p.status='DRAFT';
  if(!p.priceCents)p.missing.push(p.currency!=='USD'?'Confirmed USD selling price':'Confirmed full-truckload price');
  if(!p.shipsFrom){p.shipsFrom='Not published';p.missing.push('Shipping origin');}
  if(!p.palletCount)p.missing.push('Exact pallet count');
  if(!p.units)p.missing.push('Exact item count');
  p.missing.push('Measured shipping weight','Verified allocation availability');
  p.delivery=p.delivery||'Freight and contractual FOB/EXW terms must be confirmed for the allocated load.';
  p.description=[p.sourceDescription,'Published specifications',...Object.entries(p.specifications||{}).map(([k,v])=>`${k}: ${v}`),`Supplier-listed price: ${p.sourcePriceText||'Quote required'} (${p.currency}; ${p.priceBasis})`,'Fulfillment',p.delivery,'Import notes','Supplier descriptions and photographs describe the advertised program or lot at capture. Confirm the allocated merchandise, availability, current price, condition and freight before sale. This imported listing is a draft pending review and deployment of its local images.'].filter(Boolean).join('\n\n');
  products.push(p);return p;
}

async function shopify(supplier,base,collection,prefix) {
  const start=products.length;let count=0;
  const cart=JSON.parse(await page(`${base}/cart.js`));if(cart.currency!=='USD')throw Error(`${supplier}: unexpected currency`);
  for(let n=1;n<=20;n++) {
    const primary=JSON.parse(await page(`${base}/collections/${collection}/products.json?limit=250&page=${n}`)).products;
    const additional=expand?JSON.parse(await page(`${base}/products.json?limit=250&page=${n}`)).products:[];
    const primaryIds=new Set(primary.map(p=>p.id));
    const rows=[...primary.map(p=>({...p,inTruckloadCollection:true})),...additional.filter(p=>!primaryIds.has(p.id))];
    if(!Array.isArray(rows))throw Error('Invalid Shopify collection');if(!rows.length)break;count+=rows.length;
    await batch(rows,async p=>{
      const url=`${base}/products/${p.handle}`;const html=await page(url);const $=load(html);
      const specs=pairs($,'.rx-spec-grid > div, .rx-spec-grid > dl, table.product-specs tr');
      $('.rx-spec-grid dt').each((i,e)=>{specs[clean($(e).text())]=clean($(e).next('dd').text());});
      const body=textOf(p.body_html);
      if(expand&&supplier==='REMEX Liquidation'&&!p.inTruckloadCollection&&!/truckload/i.test(specs['Load type']||specs['Load Type']||'')){
        excluded.push({supplier,url,title:p.title,reason:'No published truckload load-type specification'});return;
      }
      for(const line of body.split('\n')){const m=line.match(/^(Quantity|Location|Total Est\. Retail|Condition):\s*(.+)$/i);if(m)specs[m[1]]=m[2];}
      const media=(p.images||[]).map(image=>image.src);
      const downloadable=unique($('a[href]').map((i,e)=>$(e).attr('href')).get().filter(h=>/\.(pdf|xlsx?|csv)(?:\?|$)/i.test(h))).map(h=>new URL(h,base).href);
      for(const v of p.variants) {
        const multiple=p.variants.length>1;const title=p.title+(multiple?` — ${v.title}`:'');
        const sourcePriceCents=Math.round(Number(v.price)*100);
        const config=Object.entries(specs).filter(([k])=>/quantity|pallet|load type|minimum order/i.test(k)).map(([,v])=>v).join(' ');
        const sourceDescription=body||'No narrative description published by supplier.';
        const row=build({supplier,externalSku:`${prefix}-TL-${multiple?v.id:p.id}`,slug:`${prefix.toLowerCase()}-${p.handle}${multiple?`-${slugify(v.title)}`:''}`,url,title,sourceDescription,specifications:{...specs,...(multiple?{'Variant':v.title}:{}),'Supplier SKU':v.sku||'Not published'},sourcePriceCents,currency:cart.currency,sourcePriceText:`$${v.price}`,priceBasis:'full truckload',conditionText:specs.Condition||'Not specified',shipsFrom:specs['FOB location']||specs.Location||'',palletCount:exact(specs['Pallet count']||'')||palletCount(config),units:exact((specs.Quantity||'').replace(/\s*(ea|units|pieces)\.?$/i,'')),delivery:specs['FOB location']?`FOB ${specs['FOB location']}. Freight quoted separately; confirm allocation-specific terms.`:undefined,sourceAvailable:v.available,sourceId:String(p.id),variantId:String(v.id),sourceUpdatedAt:p.updated_at,photoUrls:media,documentUrls:downloadable,rawVariants:p.variants});
        if(!/truckload/i.test(config+' '+title+' '+body)&&supplier==='REMEX Liquidation')row.missing.push('Truckload configuration');
      }
    });
    if(rows.length<250)break;
    if(n===20)throw Error('Shopify pagination limit reached');
  }
  sources.push({supplier,collection:`${base}/collections/${collection}`,discovered:count,captured:products.length-start,excluded:excluded.filter(p=>p.supplier===supplier).length});
}
async function scandi() {
  const base='https://www.scandistockliquidation.com';const collection=`${base}/product-category/truckload/`;
  const first=load(await page(collection));let expected=Number(first('.woocommerce-result-count').first().text().match(/of\s+(\d+)/)?.[1]);
  const urls=new Set();let maxPage=1;
  first('a.page-numbers').each((i,e)=>{maxPage=Math.max(maxPage,Number(first(e).text())||Number(first(e).attr('href')?.match(/page\/(\d+)/)?.[1])||1);});
  function collect($){$('li.product a[href*="/product/"]').each((i,e)=>urls.add($(e).attr('href').split('?')[0]));}
  collect(first);for(let n=2;n<=maxPage;n++)collect(load(await page(`${collection}page/${n}/`)));
  if(expand){const sitemap=load(await page(`${base}/product-sitemap.xml`),{xml:true});sitemap('url > loc').each((i,e)=>urls.add(sitemap(e).text()));expected=urls.size;}
  const start=products.length;
  await batch([...urls],async url=>{
    const $=load(await page(url));const ld=jsonProducts($)[0];const offer=Array.isArray(ld?.offers)?ld.offers[0]:ld?.offers;
    const title=clean($('h1.product_title').text());if(!title)throw Error(`Missing product title: ${url}`);
    const specs=pairs($,'.woocommerce-product-attributes tr');
    const short=textOf($('.woocommerce-product-details__short-description').html());
    const full=textOf($('#tab-description').html());
    const narrative=unique([short,full]).join('\n\n');
    const fullLoad=/truck\s*loads?|full\s+load/i.test(title+' '+narrative)||[...narrative.matchAll(/\b(\d+)\s+(?:pallets?|gaylords?)\b/gi)].some(m=>Number(m[1])>=20&&Number(m[1])<=60);
    if(!fullLoad){
      excluded.push({supplier:'Scandi Stock Liquidation',url,title,reason:'Pallet/casepack or no published complete-truckload configuration',sourceDescription:narrative,sourcePrice:clean($('.summary > .price').first().text()),currency:offer?.priceCurrency||'EUR'});
      return;
    }
    const gallery=unique($('.woocommerce-product-gallery__image a').map((i,e)=>$(e).attr('href')).get());
    $('.woocommerce-product-gallery__image a').each((i,e)=>{
      const original=$(e).attr('href');const img=$(e).find('img');
      const sizes=(img.attr('srcset')||'').split(',').map(s=>s.trim().split(/\s+/)).sort((a,b)=>parseInt(b[1]||'0')-parseInt(a[1]||'0')).map(s=>s[0]);
      photoAlternates.set(original,unique([...sizes,img.attr('src')]).filter(src=>src!==original));
    });
    if(!gallery.length&&ld?.image)gallery.push(typeof ld.image==='string'?ld.image:ld.image.url);
    const id=$('button[name="add-to-cart"]').attr('value')||hash(url);
    build({supplier:'Scandi Stock Liquidation',externalSku:`SCANDI-TL-${id}`,slug:`scandi-${url.split('/').filter(Boolean).at(-1)}`,url,title,sourceDescription:unique([short,full]).join('\n\n'),specifications:specs,sourcePriceCents:Math.round(Number(offer?.price||$('#product_price_whatsapp_simple').val()||0)*100),sourcePriceText:clean($('.summary > .price').first().text()),currency:offer?.priceCurrency||'EUR',priceBasis:'full truckload',conditionText:specs.Condition||'Not specified',shipsFrom:specs['FOB Location']||specs['Ships From']||narrative.match(/\bFOB\s*:?\s*([^\n.]+)/i)?.[1]||'',palletCount:palletCount(narrative),delivery:narrative.match(/\bFOB\s*:?\s*([^\n.]+)/i)?.[1]?`FOB ${narrative.match(/\bFOB\s*:?\s*([^\n.]+)/i)[1]}; confirm freight and allocation terms.`:undefined,sourceAvailable:/InStock/.test(offer?.availability||''),photoUrls:gallery,documentUrls:[],sourceId:String(id)});
  });
  sources.push({supplier:'Scandi Stock Liquidation',collection,expected,discovered:urls.size,captured:products.length-start,excluded:excluded.filter(p=>p.supplier==='Scandi Stock Liquidation').length});
}
async function specials() {
  const base='https://www.truckloadliquidations.com';const collection=`${base}/truckload-specials`;const $=load(await page(collection));
  let urls=unique($('a').filter((i,e)=>/VIEW MORE DETAILS/i.test($(e).text())).map((i,e)=>new URL($(e).attr('href'),base).href).get());
  if(expand){const sitemap=load(await page(`${base}/sitemap.xml`),{xml:true});urls=unique([...urls,...sitemap('url > loc').map((i,e)=>sitemap(e).text()).get().filter(url=>!/privacy|terms|contact|quote|faq|frequently|reviews|how-to|about/i.test(url))]);}
  const start=products.length;
  await batch(urls,async url=>{
    const $=load(await page(url));const root=$('#dm_content').clone();root.find('script,style,noscript,iframe,form,header,footer').remove();
    const headings=root.find('h1,h2,h3,p,li').map((i,e)=>clean($(e).text()).replace(/\s+/g,' ')).get().filter(t=>t&&!/^(slide title(?: write your caption here)?(?: button)?|write your caption here|button)$/i.test(t)&&!t.includes('&amp;'));
    let end=headings.findIndex(t=>/Related Truckload Categories|CUSTOMERS ALSO WERE/i.test(t));const lines=end>=0?headings.slice(0,end):headings;
    const title=clean(root.find('h1').first().text())||lines[0];
    const body=unique(lines).join('\n');const priceLine=lines.find(t=>/^PRICE:/i.test(t))||'';
    if(!/PRODUCT CODE:/i.test(body)||!/truck\s*load/i.test(title+' '+body)){excluded.push({supplier:'Truckload Liquidations',url,title,reason:'Category/editorial page, not an individual truckload offer'});return;}
    const code=body.match(/PRODUCT CODE:\s*([^|\n]+)/i)?.[1]?.trim()||slugify(title);
    const photos=unique(root.find('img').map((i,e)=>$(e).attr('src')).get().filter(src=>src&&!/logo|badge/i.test(src)));
    // Slide image originals can live in data-src instead of src; exclude recommendation tiles.
    root.find('[data-element-type="dSliderId"] img').each((i,e)=>{const src=$(e).attr('data-src')||$(e).attr('src');if(src&&!/logo|badge/i.test(src)&&!photos.includes(src))photos.push(src);});
    const origin=[...body.matchAll(/ship(?:s|ped)?\s+(?:directly\s+)?from\s+([^.!\n]+)/gi)].at(-1)?.[1]||'';
    build({supplier:'Truckload Liquidations',externalSku:`TLL-TL-${code}`,slug:`tll-${url.split('/').filter(Boolean).at(-1)}`,url,title,sourceDescription:body,specifications:{'Product code':code,'Advertised price':priceLine||'Not published','Shipping origin (source statement)':origin||'Not published'},sourcePriceCents:money(priceLine),sourcePriceText:priceLine,currency:'USD',priceBasis:'full truckload',conditionText:body.match(/(?:Condition|CONDITION):?\s*([^\n]+)/)?.[1]||'See supplier description',shipsFrom:origin,palletCount:Number(body.match(/\b(\d+)\s+(?:tall and full\s+|tall\s+)?pallets?\s+per truckload/i)?.[1]||0),photoUrls:photos,documentUrls:[],sourceAvailable:/IN STOCK/i.test(body)});
  });
  sources.push({supplier:'Truckload Liquidations',collection,discovered:urls.length,captured:products.length-start,excluded:excluded.filter(p=>p.supplier==='Truckload Liquidations').length});
}
async function smart() {
  const collection='https://smartsourcewholesale.com/inventory/';const $=load(await page(collection));const start=products.length;
  const cards=$('.ssw-inventory-browser__card').toArray();
  await batch(cards.map(e=>({url:$(e).find('h3 a').attr('href'),card:$.html(e)})),async item=>{
    const $=load(await page(item.url));const main=$('main');const pallet=main.find('.pallet').first();const specs=pairs($,'main .pallet:first tr');
    // Cheerio's :first is scoped to the document; fall back to the first actual pallet table.
    pallet.find('tr').each((i,e)=>{const k=clean($(e).find('th').text()).replace(/:$/,'');const v=clean($(e).find('td').text());if(k&&v)specs[k]=v;});
    const title=clean(pallet.find('h1').text());if(!title)throw Error(`Missing Smart Source detail: ${item.url}`);
    const desc=unique(pallet.find('p').map((i,e)=>textOf($(e).html())).get()).join('\n\n');
    if(!/truckload|full load/i.test(`${specs['Load Type']} ${title} ${desc}`)){excluded.push({supplier:'Smart Source Wholesale',url:item.url,title,reason:'No complete truckload offering; pallet-only or unspecified load type'});return;}
    const priceText=clean(pallet.find('h2').text());
    let priceBasis=/per\s*(?:piece|item|unit)|a piece/i.test(priceText+' '+desc)?'per item':/per\s*pallet|a pallet/i.test(priceText+' '+desc)?'per pallet':/varies depending|varies by|starting|\bfrom\s*\$|\$[\d,.]+\s*[-–]\s*\$/i.test(priceText+' '+desc)?'variable / quote required':'full truckload';
    const prices=unique((desc.match(/\$[\d,]+(?:\.\d{1,2})?/g)||[]).map(p=>money(p)));
    if(prices.length>1)priceBasis='multiple configurations / quote required';
    const photos=unique(main.find('.splide__slide img, .wp-block-post-featured-image img').map((i,e)=>$(e).closest('a').attr('href')||$(e).attr('src')).get().filter(x=>x&&/wp-content\/uploads/.test(x)));
    if(!photos.length){const card=load(item.card);const photo=card('img').first().attr('src');if(photo)photos.push(photo);}
    build({supplier:'Smart Source Wholesale',externalSku:`SSW-TL-${main.find('article[id^="post-"]').attr('id')?.replace('post-','')||hash(item.url)}`,slug:`ssw-${item.url.split('/').filter(Boolean).at(-1)}`,url:item.url,title,sourceDescription:desc,specifications:specs,sourcePriceCents:money(priceText),sourcePriceText:priceText,currency:'USD',priceBasis,conditionText:specs.Condition||'See supplier description',shipsFrom:specs['Ships From']||'',palletCount:exact(specs['Pallet Count']||''),units:exact(specs['Piece per Load']||''),photoUrls:photos,documentUrls:[],sourceAvailable:specs.Availability||'Not specified'});
  });
  $('.ssw-inventory-manifests__card').each((i,e)=>{
    const card=$(e);documents.push({supplier:'Smart Source Wholesale',title:clean(card.find('h3').text()),sourceUrl:card.find('a[href]').attr('href'),specifications:pairs($,card.find('.ssw-inventory-manifests__meta-row').toArray())});
  });
  sources.push({supplier:'Smart Source Wholesale',collection,discovered:cards.length,captured:products.length-start,excluded:excluded.filter(x=>x.supplier==='Smart Source Wholesale').length,manifestGroups:documents.length});
}
async function l4s() {
  const base='https://www.liquidation4sale.com';const collection=`${base}/truckloads`;const $=load(await page(collection));
  const script=$('script[type="module"][src]').attr('src');if(!script)throw Error('Missing public catalog bundle');
  const rows=literalProductCatalog(await page(new URL(script,base).href)).filter(p=>p.type==='Truckload');const start=products.length;
  for(const p of rows){
    const specs=p.specifications||{};
    build({supplier:'Liquidation4Sale',externalSku:`L4S-TL-${p.id}`,slug:`l4s-${p.slug}`,url:`${base}/product/${p.slug}`,title:p.title,sourceDescription:[p.description,...(p.features||[])].join('\n\n'),specifications:{...specs,'Advertised quantity':p.units||'Not published','Estimated retail value':p.retailValue||'Not published','Source program':p.source||'Not published'},sourcePriceCents:Math.round(p.price*100),sourcePriceText:`$${p.price}`,currency:'USD',priceBasis:'full truckload',conditionText:p.condition||'Not specified',shipsFrom:specs['FOB Location']||'',delivery:specs['FOB Location']?`FOB ${specs['FOB Location']}; confirm freight and allocation-specific terms.`:undefined,palletCount:exact((specs['Pallet Count']||'').replace(/\s+pallets?$/i,'')),photoUrls:(p.images||[]).map(i=>new URL(i.url,base).href),documentUrls:[],sourceAvailable:p.inStock,rawDetails:p});
  }
  sources.push({supplier:'Liquidation4Sale',collection,discovered:rows.length,captured:products.length-start});
}
async function downloadAssets() {
  const photos=new Map();const urls=unique(products.flatMap(p=>p.photoUrls));
  let done=0;
  await batch(urls,async url=>{
    const cached=`${ROOT}/image-cache/${hash(url)}.json`;
    if(!refresh)try{const p=JSON.parse(await readFile(cached,'utf8'));await stat(`public${p.src}`);photos.set(url,p);done++;return;}catch{}
    let data, downloadedUrl=url;
    for(const candidate of [url,...(photoAlternates.get(url)||[])]){
      try{data=await bytes(candidate,25*1024*1024);downloadedUrl=candidate;break;}catch(error){if(candidate===[url,...(photoAlternates.get(url)||[])].at(-1))throw error;}
    }
    const meta=await sharp(data).metadata();
    if(!meta.width||!meta.height||meta.width<100||meta.height<100)throw Error(`Invalid product image: ${url}`);
    const ext=({jpeg:'jpg',png:'png',webp:'webp',avif:'avif'})[meta.format];if(!ext)throw Error(`Unsupported image: ${url}`);
    const photo={sourceUrl:url,downloadedUrl,src:`/images/products/${hash(data)}.${ext}`,width:meta.width,height:meta.height,bytes:data.length};
    await writeFile(`public${photo.src}`,data);await writeFile(cached,JSON.stringify(photo));photos.set(url,photo);
    if(++done%50===0)console.log(`Downloaded ${done}/${urls.length} photos`);
  },4);
  for(const p of products){p.imageSources=p.photoUrls.map(url=>photos.get(url)).filter(Boolean);p.images=unique(p.imageSources.map(x=>x.src));if(p.imageSources.length!==p.photoUrls.length)p.missing.push('Some gallery images failed to download');if(!p.images.length)p.missing.push('Product photographs');}
  for(const p of products)for(const sourceUrl of p.documentUrls)documents.push({supplier:p.supplier,title:p.title,sourceUrl,productSku:p.externalSku});
  await batch(documents,async d=>{
    if(/health.insurance|change.form/i.test(d.sourceUrl)){d.excluded='Supplier manifest link points to an unrelated document; not downloaded';return;}
    const ext=new URL(d.sourceUrl).pathname.match(/\.(xlsx?|pdf|csv)$/i)?.[1]?.toLowerCase();
    if(!ext){d.excluded='Not a recognized manifest file';return;}
    d.src=`/manifests/truckloads/${hash(d.sourceUrl)}.${ext}`;
    try{await stat(`public${d.src}`);}catch{const data=await bytes(d.sourceUrl);if(ext==='xlsx'&&data.subarray(0,2).toString()!=='PK')throw Error('Invalid spreadsheet download');if(ext==='pdf'&&data.subarray(0,4).toString()!=='%PDF')throw Error('Invalid PDF download');await writeFile(`public${d.src}`,data);}
    d.bytes=(await stat(`public${d.src}`)).size;
  });
  for(const p of products){p.documents=documents.filter(d=>d.productSku===p.externalSku&&d.src);if(p.documents.length)p.description+='\n\nLocal supporting documents\n'+p.documents.map(d=>d.src).join('\n');}
}
await Promise.all([`${ROOT}/raw`,`${ROOT}/image-cache`,'public/images/products','public/manifests/truckloads'].map(p=>mkdir(p,{recursive:true})));
for(const [name,work]of [['Select',()=>shopify('Select Liquidation','https://selectliquidation.com','all-truckloads','SELECT')],['REMEX',()=>shopify('REMEX Liquidation','https://remexliquidation.com','truckloads-liquidation','REMEX')],['Scandi',scandi],['Truckload Liquidations',specials],['Smart Source',smart],['Liquidation4Sale',l4s]]) {
  try{await work();console.log(`${name}: ${products.length} total captured`);}catch(e){errors.push({source:name,error:e.message});console.error(name,e.message);}
}
await downloadAssets();
products.sort((a,b)=>a.externalSku.localeCompare(b.externalSku));
const snapshot={fetchedAt:new Date().toISOString(),total:products.length,sources,products,documents,excluded,errors};
await writeFile('prisma/six-source-truckloads.json',JSON.stringify(snapshot,null,2)+'\n');
await writeFile(`${ROOT}/report.json`,JSON.stringify({fetchedAt:snapshot.fetchedAt,total:snapshot.total,sources,documents:documents.length,downloadedDocuments:documents.filter(d=>d.bytes).length,excluded,errors,localImages:unique(products.flatMap(p=>p.images)).length},null,2)+'\n');
console.log(JSON.stringify({total:products.length,sources,documents:documents.length,errors:errors.length}));
if(errors.length)process.exitCode=1;
