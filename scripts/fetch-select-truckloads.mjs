import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import sharp from 'sharp';

const collection = 'https://selectliquidation.com/collections/all-truckloads';
const selection = {
  'whatnot-truckloads': { category:'general-merchandise',condition:'MIXED',pallets:0,details:'An Amazon FC and/or LPN program intended for live-auction and Whatnot resale. The listed mix includes small, shippable electronics, general merchandise, cosmetics, health and beauty goods, named-brand clothing and footwear. The advertised load spans approximately 5,000–15,000 items across 24–26 pallets. Item-level condition is not specified beyond the FC/LPN source classification; confirm it for the allocated load.' },
  'mixed-grocery': { category:'grocery-beverages',condition:'SHELF_PULL',pallets:0,details:'A supermarket-sourced mix of shelf-pull grocery merchandise in 24–48 pallets per truckload. Examples include cereal, rice, coffee, granola and protein bars, snacks, beverages, canned goods and other non-perishable foods. Brand examples listed include Nabisco, Nestle, Pepsi, Mars, Ferrero, Kellogg’s and Powerade; no particular brand mix is guaranteed. The source describes both in-date and mixed-date inventory, so this is not a guarantee that every item has the same date status. Item-level dates and the actual assortment must be confirmed.' },
  'walmart-bicycles': { category:'sports-outdoors',condition:'CUSTOMER_RETURN',pallets:0,details:'A Walmart-origin bicycle return program offered in palletized and floor-loaded configurations. Named examples include Mongoose, Schwinn, Huffy, Roadmaster, Disney, Hello Kitty, Razor and Dynacraft, without a guaranteed allocation of any brand. The source headline estimates 350 bikes, while its narrative gives an average near 300 and a possible shipping capacity up to 450. These are different source estimates rather than an exact count. Confirm the assigned quantity, packaging and item condition. Resale channels mentioned include online sellers, auctions, flea markets and swap meets.' },
  'wayfair-furniture': { category:'furniture',condition:'MIXED',pallets:0,details:'A Wayfair-origin bulk furniture assortment of returns, overstock, closeouts and liquidation stock. The published configuration is approximately 200–300 items across 24 pallet spaces; pallet spaces should not be read as a confirmed count of physical pallets. Examples span living-room, office, baby/nursery, dining-room and bedroom furniture, sofas, bedroom sets, outdoor/patio products, rugs, headboards, storage, accessories and home decor. Product mix and condition vary with the allocation.' },
  'wen-tools': { category:'tools-hardware',condition:'MIXED',pallets:24,details:'A WEN distribution-channel truckload advertised as approximately 800–1,200 tools on 24 pallets. It combines new merchandise with some returns. The published assortment examples include power and hand tools, generators, lawn and garden equipment, saws, drills, shop vacuums, tape measures, door hardware, stud finders, table saws, string trimmers and hedge trimmers. The supplier describes export availability and resale through retail, auctions, discount outlets, flea markets, online channels, nonprofit stores and thrift shops.' },
  'baby-merchandise': { category:'toys-baby',condition:'CUSTOMER_RETURN',pallets:0,details:'An Amazon-origin baby-merchandise return program with approximately 600 mixed items. The summary gives 24–26 pallets, while the narrative describes 24 pallets; confirm the actual allocation before arranging transport. Named brand examples include Graco and BabyNova, alongside other car-seat and stroller manufacturers. The listed assortment may contain strollers, car seats, baby toys, nursery decor, feeding accessories and related baby products. Retail, bin-store, online and flea-market resale channels are mentioned; item suitability and condition must be checked for the specific goods.' },
  'kohls-apparel': { category:'apparel',condition:'MIXED',pallets:0,details:'A Kohl’s-origin apparel assortment supplied in case-packed pallets. The advertised allocation varies from approximately 10,000 to 20,000 pieces across 24–36 pallets. Categories include casual and formal wear, sportswear, activewear, children’s clothing and footwear. Examples include dresses, shirts, trousers, jackets, children’s outfits and Nike merchandise, without guaranteeing a particular brand allocation. The summary describes returns and overstock; the narrative additionally mentions clean returns and shelf pulls, so individual condition and packaging should be confirmed.' },
  'walmart-appliances': { category:'appliances',condition:'MIXED',pallets:0,details:'A Walmart-origin appliance program advertised as approximately 900 mixed items across 24–26 pallets, with pallet heights around six to seven feet. The summary describes new and box-damaged merchandise, but the narrative also mentions shelf pulls and returns. Confirm the condition of the actual allocation rather than treating every appliance as new. Product examples include refrigerators, microwaves, ovens, washing machines, dryers, toasters, blenders, coffee makers, air conditioners, heaters and some electronics or technology accessories.' },
};
const decode = text => String(text).replace(/&#x([a-f\d]+);/gi,(_,n)=>String.fromCodePoint(parseInt(n,16))).replace(/&#(\d+);/g,(_,n)=>String.fromCodePoint(Number(n))).replace(/&amp;|&quot;|&apos;|&nbsp;/g,entity=>({'&amp;':'&','&quot;':'"','&apos;':"'",'&nbsp;':' '}[entity]));
const plain = text => decode(text.replace(/<[^>]*>/g,' ')).replace(/\s+/g,' ').trim();
async function get(url) { const response=await fetch(url,{signal:AbortSignal.timeout(45000)});if(!response.ok)throw Error(`Source request failed (${response.status}): ${url}`);return response; }
async function image(url) {
  const response=await get(url);
  if(!response.headers.get('content-type')?.startsWith('image/'))throw Error('Product photo returned non-image content');
  const bytes=Buffer.from(await response.arrayBuffer());if(bytes.length>25*1024*1024)throw Error('Photo exceeds 25MB');
  const meta=await sharp(bytes).metadata();const ext=({jpeg:'jpg',png:'png',webp:'webp',avif:'avif'})[meta.format];
  if(!ext||!meta.width||!meta.height||meta.width<150||meta.height<150)throw Error('Invalid or undersized product photo');
  const src=`/images/products/${createHash('sha256').update(bytes).digest('hex').slice(0,24)}.${ext}`;
  await writeFile(`public${src}`,bytes);return {sourceUrl:url,src,width:meta.width,height:meta.height};
}
async function main() {
  await mkdir('tmp/select-truckloads',{recursive:true});await mkdir('public/images/products',{recursive:true});
  const cart=await (await get('https://selectliquidation.com/cart.js')).json();
  if(cart.currency!=='USD')throw Error('Source currency is not verified as USD');
  const data=await (await get(`${collection}/products.json?limit=250`)).json();
  if(!Array.isArray(data.products))throw Error('Invalid source catalog');
  await writeFile('tmp/select-truckloads/catalog.json',JSON.stringify(data,null,2));
  const products=[];
  for(const[handle,config]of Object.entries(selection)) {
    const p=data.products.find(product=>product.handle===handle);
    if(!p||p.variants.length!==1||!p.body_html)throw Error(`Review changed or incomplete source: ${handle}`);
    const variant=p.variants[0];
    const fields={};
    for(const paragraph of p.body_html.matchAll(/<p\b[^>]*>([\s\S]*?)<\/p>/gi)) {
      const row=plain(paragraph[1]).match(/^(Quantity|Location|Total Est\. Retail|Condition):\s*(.+)$/i);
      if(row)fields[row[1].toLowerCase()]=row[2];
    }
    for(const key of ['quantity','location','total est. retail','condition'])if(!fields[key])throw Error(`Missing ${key}: ${handle}`);
    const origin=fields.location.replace(/^Shipped.*?Distribution Centers (?:in|across)\s+/i,'');
    if(!origin||origin.length>250)throw Error(`Unverified origin: ${handle}`);
    const priceCents=Math.round(Number(variant.price)*100);
    if(!Number.isSafeInteger(priceCents)||priceCents<=0)throw Error(`No full-load price: ${handle}`);
    const photoSources=[];
    for(const photo of p.images)photoSources.push(await image(photo.src));
    if(!photoSources.length)throw Error(`Missing product gallery: ${handle}`);
    const specifications={ 'Source listing':p.title,'Advertised quantity/configuration':fields.quantity,'Shipping origin':origin,'Origin details':fields.location,'Supplier condition':fields.condition,'Supplier-estimated retail value':fields['total est. retail'],'Listed merchandise price':`$${(priceCents/100).toFixed(2)} USD` };
    const delivery=`Ships from ${origin}. Confirm the assigned distribution center and freight arrangements before purchase. The product description identifies origins but does not state contractual FOB or EXW terms.`;
    const description=`${config.details}\n\nPublished load specifications\n${Object.entries(specifications).map(([label,value])=>`${label}: ${value}`).join('\n')}\n\nFulfillment details\n${delivery}\n\nAvailability and documentation\nThe supplier lists this offer as ${variant.available?'in stock':'unavailable'} at capture. Exact allocation quantities, measured weight and an itemized manifest are not publicly supplied. Quantity ranges and estimated retail values are source estimates, not exact counts or guaranteed proceeds. Confirm the actual allocation, current photographs, price and shipping arrangements before ordering.`;
    products.push({supplier:'Select Liquidation',externalSku:`SELECT-TL-${p.id}`,slug:`select-${p.handle}`,url:`https://selectliquidation.com/products/${p.handle}`,title:/truckload/i.test(p.title)?p.title:`${p.title} Truckload`,description,specifications,categorySlug:config.category,priceCents,condition:config.condition,conditionText:fields.condition,lotSize:'TRUCKLOAD',palletCount:config.pallets,units:0,weightLbs:0,shipsFrom:origin,delivery,brand:handle==='wen-tools'?'WEN':'',available:variant.available?1:0,status:variant.available?'ACTIVE':'SOLD_OUT',images:[...new Set(photoSources.map(photo=>photo.src))],imageSources:photoSources,missing:['Exact allocation quantity','Measured weight','Allocation manifest','Contractual FOB/EXW terms'],sourceDetails:{source:p.vendor,originalSku:variant.sku||'',currency:cart.currency}});
    await writeFile(`tmp/select-truckloads/${handle}.json`,JSON.stringify(p,null,2));
    console.log(`Downloaded ${p.title}: $${(priceCents/100).toFixed(2)}, ${photoSources.length} local photos, origin ${origin}`);
  }
  const prior=JSON.parse(await readFile('prisma/truckload-products.json','utf8'));
  const combined=[...prior.products.filter(p=>p.supplier!=='Select Liquidation'),...products];
  await writeFile('prisma/truckload-products.json',JSON.stringify({fetchedAt:new Date().toISOString(),total:combined.length,products:combined},null,2)+'\n');
  console.log(`Prepared ${products.length} Select Liquidation truckloads; retained ${combined.length-products.length} earlier offers. No database records changed.`);
}
main().catch(error=>{console.error(error.message);process.exitCode=1;});
