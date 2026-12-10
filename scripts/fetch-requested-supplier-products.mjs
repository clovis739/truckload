/** Public truckload/pallet catalogs only. Preserve raw product data, metadata and original media. */
import {readFile,writeFile,mkdir,stat} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {load} from 'cheerio';
import sharp from 'sharp';

const ROOT='tmp/requested-suppliers',products=[],excluded=[],errors=[],sources=[];
const hash=value=>createHash('sha256').update(value).digest('hex').slice(0,24);
const clean=value=>String(value||'').replace(/\u00a0/g,' ').replace(/\s+/g,' ').trim();
const unique=values=>[...new Set(values.filter(Boolean))];
const money=value=>Math.round(Number(String(value||'').replace(/[^\d.]/g,''))*100)||0;
const slug=value=>value.toLowerCase().normalize('NFKD').replace(/[^a-z0-9]+/g,'-').replace(/^-|-$/g,'');
const condition=value=>/salvage/i.test(value)?'SALVAGE':/return/i.test(value)&&!/overstock|new|shelf/i.test(value)?'CUSTOMER_RETURN':/new|overstock/i.test(value)&&!/return|mixed/i.test(value)?'NEW':/shelf.pull/i.test(value)&&!/return/i.test(value)?'SHELF_PULL':'MIXED';
function category(value){
 for(const [re,key]of [[/bicycl|sporting/,'sports-outdoors'],[/shoe|footwear/,'shoes'],[/clothing|apparel|jeans/,'apparel'],[/baby|toy/,'toys-baby'],[/drug store|diaper|personal care|health|beauty/,'health-beauty'],[/grocery|food|snack|beverage/,'grocery-beverages'],[/small appliances|appliance/,'appliances'],[/furniture/,'furniture'],[/tools?|hardware|home depot|lowes/,'tools-hardware'],[/electronic|computer|laptop/,'electronics'],[/bedding|housewares|bathroom|kitchen/,'home-kitchen']])if(re.test(value.toLowerCase()))return key;
 return 'general-merchandise';
}
function textOf(html){const $=load(html||'',null,false);$('script,style,form,iframe,noscript').remove();$('br').replaceWith('\n');$('p,div,h1,h2,h3,h4,li,tr').append('\n');return $.root().text().split('\n').map(clean).filter(Boolean).join('\n');}
async function bytes(url,max=40*1024*1024){for(let attempt=0;attempt<3;attempt++){try{const r=await fetch(url,{headers:{'User-Agent':'PrimeSourceCatalogImport/1.0'},signal:AbortSignal.timeout(45000)});if(!r.ok)throw Error(`HTTP ${r.status}`);const data=Buffer.from(await r.arrayBuffer());if(data.length>max)throw Error('File exceeds size limit');return data;}catch(error){if(attempt===2)throw Error(`${url}: ${error.message}`);}}}
async function page(url){const file=`${ROOT}/raw/${hash(url)}.txt`;if(!process.argv.includes('--refresh'))try{return await readFile(file,'utf8');}catch{}const result=(await bytes(url)).toString('utf8');await writeFile(file,result);return result;}
async function batch(items,work,size=3){for(let i=0;i<items.length;i+=size)await Promise.all(items.slice(i,i+size).map(async item=>{try{await work(item);}catch(error){errors.push({item:typeof item==='string'?item:item.url||item.handle,error:error.message});console.error(error.message);}}));}
function metadata($){const metas={};$('meta[name],meta[property]').each((i,e)=>{const key=$(e).attr('name')||$(e).attr('property');if(key)metas[key]=$(e).attr('content')||'';});const jsonLd=[];$('script[type="application/ld+json"]').each((i,e)=>{try{jsonLd.push(JSON.parse($(e).text()));}catch{}});return {title:clean($('title').text()),description:metas.description||'',canonical:$('link[rel="canonical"]').attr('href')||'',meta:metas,jsonLd};}
function pairs($,root){const result={};root.find('p,li').each((i,e)=>{const strong=$(e).find('strong').first();const key=clean(strong.text()).replace(/:$/,'');const whole=clean($(e).text());if(key&&whole.startsWith(strong.text().trim())){const value=whole.slice(strong.text().trim().length).replace(/^\s*:\s*/,'').trim();if(value)result[key]=value;}});root.find('tr').each((i,e)=>{const cells=$(e).find('td,th');if(cells.length>=2){const key=clean(cells.first().text()).replace(/:$/,'');const value=clean(cells.slice(1).text());if(key&&value)result[key]=value;}});return result;}
function field(specs,re){return Object.entries(specs).find(([key])=>re.test(key))?.[1]||'';}
function exactCount(value,re){if(/^(?:N\/A|not published|unknown)\b|\d[\d,]*\s*[-–—/~+]\s*\d|\d\s+to\s+\d|approximately|approx\.|over\s+\d/i.test(value))return 0;if(/truckload|trailer/i.test(value)&&/\d+\s*(?:['′]|ft\b|foot\b)/i.test(value)&&!/items|pieces|units/i.test(value))return 0;const found=value.match(re);return found?Number(found[1].replaceAll(',','')):0;}
function add(data){const old=products.find(p=>p.externalSku===data.externalSku);if(old){old.photoUrls=unique([...old.photoUrls,...data.photoUrls]);old.alternateSourceUrls=unique([...(old.alternateSourceUrls||[]),data.url]);return;}products.push({...data,categorySlug:category(data.title),condition:condition(data.conditionText),images:[],imageSources:[],documents:[]});}
await Promise.all([`${ROOT}/raw`,`${ROOT}/image-cache`,'public/images/products','public/manifests/truckloads'].map(dir=>mkdir(dir,{recursive:true})));
const deals='https://www.truckloaddeals.com';
try{
 const cart=JSON.parse(await page(`${deals}/cart.js`));if(cart.currency!=='USD')throw Error('Unexpected store currency');
 const rows=new Map();let collectionCount=0;
 for(const endpoint of ['/collections/truckload-liquidation-deals/products.json','/products.json'])for(let n=1;n<100;n++){
   const list=JSON.parse(await page(`${deals}${endpoint}?limit=250&page=${n}`)).products;if(!Array.isArray(list))throw Error('Missing products feed');
   if(endpoint.startsWith('/collections'))collectionCount+=list.length;
   for(const p of list)rows.set(p.id,p);if(list.length<250)break;
 }
 // Check the public product sitemap for listings not present in the collection/feed.
 const index=load(await page(`${deals}/sitemap.xml`),{xml:true});const maps=index('sitemap > loc').map((i,e)=>index(e).text()).get().filter(url=>/sitemap_products/.test(url));
 const sitemapUrls=[];for(const url of maps){const xml=load(await page(url),{xml:true});sitemapUrls.push(...xml('url > loc').map((i,e)=>xml(e).text()).get().filter(url=>new URL(url).pathname.startsWith('/products/')));}
 for(const url of sitemapUrls){const handle=new URL(url).pathname.split('/').at(-1);if(![...rows.values()].some(p=>p.handle===handle)){const data=JSON.parse(await page(`${deals}/products/${handle}.json`));if(data.product)rows.set(data.product.id,data.product);}}
 await batch([...rows.values()],async p=>{
   const type=/truckload/i.test(p.product_type+' '+p.title)?'TRUCKLOAD':/pallet/i.test(p.product_type+' '+p.title)?'PALLET':null;
   if(!type){excluded.push({supplier:'TruckloadDeals',url:`${deals}/products/${p.handle}`,reason:'Not a truckload or pallet offer'});return;}
   const url=`${deals}/products/${p.handle}`,html=await page(url),$=load(html);const body=p.body_html||'';const root=load(body,null,false);const specs=pairs(root,root.root());
   const conditionText=field(specs,/^condition$/i)||textOf(body).match(/Condition:\s*([^\n]+)/i)?.[1]||'Not published';
   const quantity=field(specs,/quantity/i),origin=field(specs,/location|ships.*from|^FOB/i);
   const variants=p.variants.map(v=>({...v,priceCents:money(v.price),compareAtPriceCents:money(v.compare_at_price)}));
   const prices=unique(variants.map(v=>v.priceCents));
   const photos=unique([...(p.images||[]).map(image=>image.src),...root('img').map((i,e)=>root(e).attr('src')).get()]).map(src=>new URL(src,deals).href);
   const imageDetails=(p.images||[]).map(image=>{
     const filename=new URL(image.src).pathname.split('/').at(-1);
     const element=$('img').toArray().find(e=>[$(e).attr('src'),$(e).attr('data-src'),$(e).attr('srcset')].some(src=>src?.includes(filename)));
     return {...image,alt:image.alt||(element?$(element).attr('alt')||'':'')};
   });
   const media=$('script[type="application/json"]').toArray().flatMap(e=>{try{const data=JSON.parse($(e).text());return Array.isArray(data.media)?data.media:[];}catch{return [];}});
   const sourceMetadata=metadata($);sourceMetadata.gallery=imageDetails;
   const links=root('a[href]').map((i,e)=>root(e).attr('href')).get().map(href=>new URL(href,deals).href);
   add({supplier:'TruckloadDeals',externalSku:`TLD-${type==='PALLET'?'PL':'TL'}-${p.id}`,slug:`tld-${p.handle}`,url,title:p.title,lotSize:type,sourceDescription:textOf(body),sourceDescriptionHtml:body,specifications:specs,tags:p.tags||[],variants,options:p.options||[],productType:p.product_type,vendor:p.vendor,sourceCreatedAt:p.created_at,sourcePublishedAt:p.published_at,sourceUpdatedAt:p.updated_at,metadata:sourceMetadata,rawProduct:p,media,sourcePriceCents:prices.length===1?prices[0]:0,priceBasis:prices.length===1?(type==='PALLET'?'per pallet lot':'full truckload'):'variant-dependent; contact for configuration',currency:'USD',sourceAvailable:variants.some(v=>v.available!==false),conditionText,shipsFrom:origin||'Not published',palletCount:type==='PALLET'?1:exactCount(quantity,/(\d[\d,]*)\s+(?:full\s+)?pallets?/i),units:exactCount(field(specs,/piece count|unit count/i),/(\d[\d,]*)/)||exactCount(quantity,/(\d[\d,]*)\s+(?:pairs|pieces|items|units)\b/i),weightLbs:0,photoUrls:photos,documentUrls:links.filter(href=>/\.(pdf|xlsx?|csv)(?:\?|$)/i.test(href)),delivery:origin?`Shipping origin: ${origin}. Confirm allocation-specific freight and delivery terms before payment.`:'Confirm shipping origin, freight and delivery terms before payment.'});
 });
 sources.push({supplier:'TruckloadDeals',collection:`${deals}/collections/truckload-liquidation-deals`,collectionCount,feedCount:rows.size,sitemapCount:sitemapUrls.length,captured:products.filter(p=>p.supplier==='TruckloadDeals').length});
 console.log(JSON.stringify(sources.at(-1)));
}catch(error){errors.push({supplier:'TruckloadDeals',error:error.message});console.error('TruckloadDeals capture:',error.message);}
try{
 const base='https://www.truckloadliquidations.com',xml=load(await page(`${base}/sitemap.xml`),{xml:true});
 const urls=unique([`${base}/target-clothing-truckload`,...xml('url > loc').map((i,e)=>xml(e).text()).get().filter(url=>!/privacy|terms|contact|quote|faq|frequently|reviews|how-to|about/i.test(url))]);
 await batch(urls,async url=>{
   const html=await page(url),$=load(html),root=$('#dm_content').clone();root.find('script,style,noscript,iframe,form,header,footer').remove();
   const title=clean(root.find('h1').first().text());
   const lines=unique(root.find('h1,h2,h3,h4,p,li,tr').map((i,e)=>clean($(e).text())).get().filter(line=>line&&!/^(slide title(?: write your caption here)?(?: button)?|write your caption here|button|(?:scroll to see )?sample photos)$/i.test(line)));
   const end=lines.findIndex(line=>/Related Truckload Categories|CUSTOMERS ALSO WERE/i.test(line));const detailLines=end>=0?lines.slice(0,end):lines;
   const body=detailLines.join('\n'),code=body.match(/PRODUCT CODE:\s*([^|\n]+)/i)?.[1]?.trim();
   if(!code||!/truckload|pallet/i.test(title)){excluded.push({supplier:'Truckload Liquidations',url,title,reason:'Category, editorial or non-product page'});return;}
   const specs=pairs($,root);const conditionText=field(specs,/condition/i)||'See published description';
   const origin=field(specs,/ships direct from|ships from|^FOB/i)||[...body.matchAll(/ship(?:s|ped)?\s+(?:directly\s+)?from\s+([^.!\n]+)/gi)].at(-1)?.[1]||'Not published';
   const slider=root.find('[data-element-type="dSliderId"]');
   const imageElements=slider.length?slider.find('img'):root.find('img');
   const imageDetails=imageElements.map((i,e)=>({src:$(e).attr('data-src')||$(e).attr('src'),alt:$(e).attr('alt')||'',srcset:$(e).attr('srcset')||''})).get().filter(image=>image.src&&!/logo|badge/i.test(image.src));
   const photos=unique(imageDetails.map(image=>new URL(image.src,base).href));
   let price=body.match(/(?:^|\n)PRICE:\s*(\$[\d,.]+)/i)?.[1]||'';
   const tags=unique(root.find('a[href]').filter((i,e)=>/truckloads|pallets/i.test($(e).text())&&!/view|browse|shipping|email|secure/i.test($(e).text())).map((i,e)=>clean($(e).text())).get());
   const type=/truckload/i.test(title)?'TRUCKLOAD':'PALLET';
   const minimum=field(specs,/minimum order/i);
   const minimumQuantity=exactCount(minimum,/(\d[\d,]*)/);
   const unitPriceEntry=Object.entries(specs).find(([key])=>/^PRICE PER (?:PIECE|SUIT|SET|PALLET)$/i.test(key));
   const unitPriceCents=unitPriceEntry?money(unitPriceEntry[1]):0;
   const explicitLotPrice=body.match(/PRICE PER LOT:\s*(\$[\d,.]+)/i)?.[1]||'';
   const basePrice=type==='PALLET'?(explicitLotPrice?money(explicitLotPrice):unitPriceCents&&minimumQuantity?unitPriceCents*minimumQuantity:money(price)):money(price);
   const pricingCalculation=type==='PALLET'&&unitPriceCents&&minimumQuantity?`${minimumQuantity} × ${unitPriceEntry[1]} (${unitPriceEntry[0]}); published minimum order, freight excluded`:explicitLotPrice?'Published price per complete pallet lot':type==='TRUCKLOAD'?'Published full truckload price':'Complete pallet price not published';
   const docLinks=root.find('a[href]').map((i,e)=>new URL($(e).attr('href'),base).href).get().filter(href=>/\.(pdf|xlsx?|csv)(?:\?|$)/i.test(href));
   add({supplier:'Truckload Liquidations',externalSku:`TLL-TL-${code}`,slug:`tll-${new URL(url).pathname.split('/').filter(Boolean).at(-1)}`,url,title,lotSize:type,sourceDescription:body,sourceDescriptionHtml:root.html(),specifications:specs,tags,metadata:metadata($),variants:[],options:[],imageDetails,sourcePriceCents:basePrice,sourcePriceText:price||explicitLotPrice,priceBasis:type==='PALLET'?'minimum pallet order':'full truckload',pricingCalculation,minimumOrder:minimum,sourceUnitPriceCents:unitPriceCents,currency:'USD',sourceAvailable:/IN STOCK/i.test(body),conditionText,shipsFrom:origin,palletCount:type==='PALLET'?(exactCount(minimum,/(\d[\d,]*)\s+pallets?/i)||1):exactCount(field(specs,/pallet count/i),/(\d[\d,]*)\s+pallets?/i),units:exactCount(field(specs,/piece count|unit count/i),/(\d[\d,]*)/)||(type==='PALLET'&&!/pallet|lot/i.test(minimum)?minimumQuantity:0),weightLbs:0,photoUrls:photos,documentUrls:docLinks,delivery:`Shipping origin: ${origin}. Confirm allocation-specific freight and delivery terms before payment.`});
 });
 sources.push({supplier:'Truckload Liquidations',entry:`${base}/target-clothing-truckload`,discovered:urls.length,captured:products.filter(p=>p.supplier==='Truckload Liquidations').length});console.log(JSON.stringify(sources.at(-1)));
}catch(error){errors.push({supplier:'Truckload Liquidations',error:error.message});console.error('Truckload Liquidations capture:',error.message);}
const photos=new Map(),photoUrls=unique(products.flatMap(p=>p.photoUrls));let completed=0;
await batch(photoUrls,async url=>{
 const cache=`${ROOT}/image-cache/${hash(url)}.json`;try{const record=JSON.parse(await readFile(cache,'utf8'));await stat(`public${record.src}`);photos.set(url,record);return;}catch{}
 const data=await bytes(url,25*1024*1024),meta=await sharp(data).metadata();if(!meta.width||!meta.height||meta.width<100||meta.height<100)throw Error(`Invalid product photo: ${url}`);
 const ext={jpeg:'jpg',png:'png',webp:'webp',avif:'avif'}[meta.format];if(!ext)throw Error('Unsupported photo format');
 const record={sourceUrl:url,src:`/images/products/${hash(data)}.${ext}`,width:meta.width,height:meta.height,bytes:data.length};await writeFile(`public${record.src}`,data);await writeFile(cache,JSON.stringify(record));photos.set(url,record);if(++completed%40===0)console.log(`Downloaded ${completed}/${photoUrls.length} gallery photos`);
},4);
for(const p of products){
 p.imageSources=p.photoUrls.map(url=>photos.get(url)).filter(Boolean);p.images=unique(p.imageSources.map(image=>image.src));
 p.missing=['Allocation-specific freight quote',...(!p.palletCount?['Exact pallet count']:[]),...(!p.units?['Exact item count']:[]),...(!p.weightLbs?['Measured shipping weight']:[]),...(p.shipsFrom==='Not published'?['Shipping origin']:[])];
 for(const url of p.documentUrls){try{const ext=new URL(url).pathname.match(/\.(pdf|xlsx?|csv)$/i)?.[1]?.toLowerCase();if(!ext)continue;const data=await bytes(url);const src=`/manifests/truckloads/${hash(data)}.${ext}`;await writeFile(`public${src}`,data);p.documents.push({sourceUrl:url,src,bytes:data.length});}catch(error){errors.push({document:url,error:error.message});}}
 if(p.imageSources.length!==p.photoUrls.length)errors.push({product:p.externalSku,error:'Incomplete image gallery'});
 if(!p.images.length)errors.push({product:p.externalSku,error:'No local product photographs'});
}
products.sort((a,b)=>a.externalSku.localeCompare(b.externalSku));
const result={capturedAt:new Date().toISOString(),total:products.length,truckloads:products.filter(p=>p.lotSize==='TRUCKLOAD').length,pallets:products.filter(p=>p.lotSize==='PALLET').length,sources,uniqueImages:unique(products.flatMap(p=>p.images)).length,imageReferences:products.reduce((n,p)=>n+p.images.length,0),products,excluded,errors};
await writeFile('prisma/requested-supplier-products.json',JSON.stringify(result,null,2)+'\n');
console.log(JSON.stringify({...result,products:undefined,excluded:excluded.length}));if(errors.length)process.exitCode=1;
