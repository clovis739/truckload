import { readFile, writeFile, mkdir } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import ts from 'typescript';
import sharp from 'sharp';

const selected = [1, 2, 3, 7, 8, 19, 22, 26];
const intros = {
  1: 'A bin-store assortment spanning household goods, consumer electronics, toys, gadgets and health/beauty merchandise. Food is excluded. Goods are described as predominantly new or like new and packed in four-foot gaylords. The listed configuration is 26 pallets, approximately 200–300 items per pallet and 5,200–7,800 items per load. The supplier positions this assortment for bin-store starting prices around $12–$15; that is a resale suggestion, not a return guarantee.',
  2: 'A Target-origin mixed electronics and small-appliance load. Listed assortment examples include headphones, soundbars, televisions, gaming consoles, connected-home devices, blenders, slow cookers, toasters, vacuum cleaners and electronic toys. The source describes tested customer returns in their original packaging from Target distribution centers. The allocation is advertised at 24–26 pallets with 1,400–1,600 items. Testing and packaging statements are supplier descriptions and should be confirmed for the assigned load.',
  3: 'A shorter e-commerce load focused on small undeliverable packages. The advertised configuration is 18–20 pallets containing more than 10,000 items across general merchandise, electronics accessories, beauty and clothing accessories. The assortment is unmanifested, so an exact item list and uniform product mix are not available. It is offered for bin-store operators and online resale businesses.',
  7: 'An Amazon customer-return load of medium-size products packed in medium-size cartons. The supplier lists household goods, electronics, toys, sports merchandise and other general merchandise as assortment examples. The configuration is 26 pallets, approximately 50–60 products per pallet and 1,300–1,560 products per load. Medium-size packaging is intended to make handling and sorting more manageable; the actual mix varies.',
  8: 'A Lowe’s-origin home-improvement return load. Assortment examples include hand and power tools, power equipment, hardware, lighting, electrical components, plumbing supplies, outdoor merchandise and garden products. The advertised load contains 26 pallets and more than 800 items in mixed-return condition. Suggested resale channels include contractors, hardware stores and home-improvement resellers.',
  19: 'An Amazon LPN health and personal-care load advertised as manifested and supplied as raw, unprocessed returns. The listed configuration is 26 tall pallets with more than 7,000 items. Assortment examples include premium beauty merchandise, vitamins, supplements, personal-care products, skin care and hair care; food is excluded. A manifest is described by the supplier, but no downloadable allocation-specific file was supplied with this public listing. Request that document and verify dates, restrictions and condition before ordering; recovery outcomes are not guaranteed.',
  22: 'An Amazon LPN footwear return load supplied without prior processing. The assortment may include athletic, casual, dress and specialty footwear from named brands carried by Amazon. The advertised configuration is 26 pallets and more than 2,700 pairs. Sizes, brand proportions and the condition of individual pairs can vary; no recovery-rate or resale-value guarantee is implied.',
  26: 'A Best Buy-origin load combining consumer electronics and small appliances. Advertised assortment examples include televisions, monitors, laptop and desktop computers, gaming consoles, audio equipment and smart-home products. The supplier describes distribution-channel customer returns totaling 24 pallets and more than 500 items. The actual allocation, accessories and operating condition need to be confirmed before purchase.',
};

async function get(url) {
  const response = await fetch(url, { signal: AbortSignal.timeout(45000) });
  if (!response.ok) throw Error(`Source request failed (${response.status}): ${url}`);
  return response;
}
const decode = text => String(text).replace(/&#x([a-f\d]+);/gi, (_, n) => String.fromCodePoint(parseInt(n, 16))).replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Number(n))).replace(/&amp;|&quot;|&apos;|&#039;|&nbsp;|&lt;|&gt;/g, entity => ({ '&amp;':'&', '&quot;':'"', '&apos;':"'", '&#039;':"'", '&nbsp;':' ', '&lt;':'<', '&gt;':'>' }[entity]));
const plain = text => decode(text.replace(/<[^>]*>/g, ' ')).replace(/\s+/g, ' ').trim();

// Read literal catalog data only. No supplier JavaScript, functions, credentials or API clients are executed.
function staticTruckloads(raw) {
  const tree = ts.createSourceFile('supplier.js', raw, ts.ScriptTarget.Latest, true, ts.ScriptKind.JS);
  const declarations = new Map();
  function collect(node) { if (ts.isVariableDeclaration(node) && ts.isIdentifier(node.name) && node.initializer) declarations.set(node.name.text, node.initializer); ts.forEachChild(node, collect); }
  collect(tree);
  function value(node, seen = new Set()) {
    if (ts.isStringLiteralLike(node)) return node.text;
    if (ts.isNumericLiteral(node)) return Number(node.text);
    if (node.kind === ts.SyntaxKind.TrueKeyword) return true;
    if (node.kind === ts.SyntaxKind.FalseKeyword) return false;
    if (node.kind === ts.SyntaxKind.NullKeyword) return null;
    if (ts.isPrefixUnaryExpression(node) && node.operator === ts.SyntaxKind.ExclamationToken) return !value(node.operand, seen);
    if (ts.isPrefixUnaryExpression(node) && node.operator === ts.SyntaxKind.MinusToken) return -value(node.operand, seen);
    if (ts.isIdentifier(node)) { if (seen.has(node.text) || !declarations.has(node.text)) throw Error('Non-static catalog reference'); return value(declarations.get(node.text), new Set([...seen, node.text])); }
    if (ts.isPropertyAccessExpression(node)) return value(node.expression, seen)[node.name.text];
    if (ts.isArrayLiteralExpression(node)) return node.elements.flatMap(element => ts.isSpreadElement(element) ? value(element.expression, seen) : [value(element, seen)]);
    if (ts.isObjectLiteralExpression(node)) {
      const result = {};
      for (const property of node.properties) {
        if (ts.isSpreadAssignment(property)) { Object.assign(result, value(property.expression, seen)); continue; }
        if (!ts.isPropertyAssignment(property) || !(ts.isIdentifier(property.name) || ts.isStringLiteralLike(property.name))) throw Error('Non-static property');
        if (['__proto__', 'constructor', 'prototype'].includes(property.name.text)) throw Error('Unsafe data key');
        result[property.name.text] = value(property.initializer, seen);
      }
      return result;
    }
    throw Error('Non-static supplier expression');
  }
  for (const expression of declarations.values()) {
    if (!ts.isArrayLiteralExpression(expression) || expression.elements.length < selected.length) continue;
    try { const rows = value(expression); if (selected.every(id => rows.some(row => row.id === id && row.type === 'Truckload'))) return rows.filter(row => selected.includes(row.id)); } catch { /* A literal product array is required. */ }
  }
  throw Error('Public truckload dataset changed; review the supplier page before importing');
}
function blockAt(html, start) {
  if (start < 0) throw Error('Missing product section');
  const tag = html.slice(start).match(/^<([\w-]+)/)?.[1];
  if (!tag) throw Error('Invalid product section');
  const tags = new RegExp(`<\\/?${tag}\\b[^>]*>`, 'gi'); tags.lastIndex = start;
  let depth = 0, match;
  while ((match = tags.exec(html))) { depth += match[0].startsWith('</') ? -1 : 1; if (depth === 0) return html.slice(start, tags.lastIndex); }
  throw Error('Incomplete product section');
}
async function localImage(url) {
  const response = await get(url);
  if (!response.headers.get('content-type')?.startsWith('image/')) throw Error('Supplier returned a non-image asset');
  if (Number(response.headers.get('content-length')) > 25 * 1024 * 1024) throw Error('Image exceeds 25MB');
  const bytes = Buffer.from(await response.arrayBuffer());
  if (bytes.length > 25 * 1024 * 1024) throw Error('Image exceeds 25MB');
  const metadata = await sharp(bytes).metadata();
  if (!metadata.width || !metadata.height || metadata.width < 150 || metadata.height < 150) throw Error('Product photograph is too small or invalid');
  const ext = ({ jpeg:'jpg', webp:'webp', png:'png', avif:'avif' })[metadata.format];
  if (!ext) throw Error('Unsupported image format');
  const local = `/images/products/${createHash('sha256').update(bytes).digest('hex').slice(0, 24)}.${ext}`;
  await writeFile(`public${local}`, bytes);
  return { sourceUrl: url, src: local, width: metadata.width, height: metadata.height };
}
const condition = text => /new.*like new|overstock.*return/i.test(text) ? 'MIXED' : /return/i.test(text) ? 'CUSTOMER_RETURN' : /new|overstock/i.test(text) ? 'NEW' : 'MIXED';

async function main() {
  await mkdir('tmp/truckload-sources', { recursive:true }); await mkdir('public/images/products', { recursive:true });
  const indexUrl = 'https://www.liquidation4sale.com/truckloads';
  const html = await (await get(indexUrl)).text();
  const script = html.match(/<script[^>]+src=["']([^"']*\/assets\/index-[^"']+\.js)/)?.[1];
  if (!script) throw Error('Supplier application source not found');
  const bundle = await (await get(new URL(script, indexUrl))).text();
  const source = staticTruckloads(bundle);
  await writeFile('tmp/truckload-sources/l4s-selected-facts.json', JSON.stringify(source, null, 2));
  const products = [];
  for (const p of source) {
    if (!(p.price > 0) || !p.specifications['FOB Location'] || !p.description || !p.features?.length || !p.images?.length) throw Error(`Incomplete source details: ${p.slug}`);
    const specs = { ...p.specifications };
    const description = `${intros[p.id]}\n\nPublished load specifications\n${Object.entries(specs).map(([label,value])=>`${label.replace(/^Your Cost Per /, 'Supplier-estimated cost per ')}: ${value}`).join('\n')}\nSupplier-estimated retail value: ${p.retailValue || 'Not provided'}\nAdvertised configuration: ${p.units}\n\nFulfillment and verification\nFOB: ${specs['FOB Location']}\nFreight is separate from the listed merchandise price. Confirm the assigned origin, available allocation and freight quote before purchase. Published quantities and per-item values are estimates, not guaranteed counts or earnings. ${p.id === 19 ? 'Allocation manifest: request the supplier-described itemized file; none was publicly downloadable.' : 'Itemized manifest: not supplied with the public listing.'} Actual measured weight is not published.`;
    const images = [];
    for (const photo of p.images) images.push(await localImage(new URL(photo.url, indexUrl).href));
    const pallet = specs['Pallet Count']?.match(/^(\d+) Pallets?(?: \(|$)/)?.[1];
    products.push({ supplier:'Liquidation4Sale', externalSku:`L4S-TL-${p.id}`, slug:`l4s-${p.slug}`, url:`https://www.liquidation4sale.com/product/${p.slug}`, title:p.title, description, specifications:specs, categorySlug:({2:'electronics',8:'tools-hardware',19:'health-beauty',22:'shoes',26:'electronics'})[p.id] || 'general-merchandise', priceCents:Math.round(p.price*100), condition:condition(p.condition), conditionText:p.condition, lotSize:'TRUCKLOAD', palletCount:pallet ? Number(pallet) : 0, units:0, weightLbs:0, shipsFrom:specs['FOB Location'], delivery:`FOB ${specs['FOB Location']}; freight quoted separately. Confirm origin for the allocated load.`, brand:'', available:p.inStock?1:0, status:p.inStock?'ACTIVE':'SOLD_OUT', images:[...new Set(images.map(photo=>photo.src))], imageSources:images, missing:['Exact unit count','Measured weight','Allocation-specific manifest'], sourceDetails:{ source:p.source, advertisedUnits:p.units, estimatedRetailValue:p.retailValue } });
    console.log(`Saved Liquidation4Sale truckload: ${p.slug} (${images.length} local images)`);
  }
  const orotex = [
    { key:'dress-shirts', path:'/truckload/mens-dress-shirts/', title:'Name Brand Men’s Dress Shirts — Full Truckload', sku:'OROTEX-TL-DRESS-SHIRTS', detail:'A truckload-equivalent allocation of new men’s dress shirts with retail tags, offered for wholesale distribution, retail resale and export. The source gives 650 pieces per pallet but does not publish a complete load count or the number of pallets. Potential brands named by the supplier include Calvin Klein, Tommy Hilfiger, Ralph Lauren, Kenneth Cole, Michael Kors, DKNY and Van Heusen; their inclusion in an allocation is not guaranteed. Minimum purchase for this offer is one truckload.', specs:{ 'Merchandise':'Men’s dress shirts', 'Condition':'Surplus / new; new with tags', 'Quantity per pallet':'650 pieces', 'Load type':'Full load / truckload equivalent', 'Minimum purchase':'1 truckload', 'Total load quantity':'Not published', 'Pallet count':'Not published', 'Shipping origin':'Hialeah, Florida (Miami area)', 'Shipping terms':'EXW / Ex Works', 'Truckload price':'Quote required; no complete-load price published' } },
    { key:'jeans', path:'/clothing/jeans/lvs-mens-jeans-special-edition/', title:'LVS Special Edition Men’s Jeans — Truckload Allocation', sku:'OROTEX-TL-LVS-SPECIAL', detail:'A special-edition men’s denim assortment offered in pallet and truckload quantities. The supplier describes one model across the assortment with assorted sizes and fits. The page identifies the brand only as LVS or an American denim brand; the exact manufacturer must be confirmed. It lists 500 pairs per pallet and a minimum purchase of one pallet, while the total truckload configuration is not published. Intended resale channels include clothing and denim stores, flea markets, online resale and export, including Latin American and Caribbean markets.', specs:{ 'Merchandise':'Men’s denim jeans', 'Condition':'Overstock / brand-new inventory', 'Quantity per pallet':'500 pairs', 'Assortment':'Single model / special edition; assorted sizes and fits', 'Available formats':'Pallets and truckload allocations', 'Supplier minimum':'1 pallet; truckload configuration requires confirmation', 'Total truckload quantity':'Not published', 'Pallet count':'Not published', 'Shipping origin':'Hialeah, Florida (Miami area)', 'Shipping terms':'EXW / Ex Works', 'Truckload price':'Quote required' } },
    { key:'family', path:'/clothing/walmart-mixed-family-clothing-lot/', title:'Mixed Family Clothing — Truckload Allocation', sku:'OROTEX-TL-FAMILY-APPAREL', detail:'A mixed adult and children’s apparel program sourced from a major U.S. retail chain. Merchandise is described as new overstock with original retail tags, in assorted sizes, styles, colors, designs and seasonal categories. The supplier offers pallet and truckload quantities, listing approximately 1,000 pieces per pallet. The description quotes $2 per piece and $2,000 for that pallet-size lot; these are reference prices for the 1,000-piece configuration, not a full-truckload price. The minimum is one pallet. The number of pallets and total quantity for a truckload allocation must be confirmed. Suitable resale channels described include family clothing stores, discount outlets, online sellers, flea markets, bin stores and exporters.', specs:{ 'Merchandise':'Mixed adult and children’s clothing', 'Condition':'Overstock; new with retail tags', 'Quantity per pallet':'Approximately 1,000 pieces', 'Available formats':'Pallets and truckload allocations', 'Supplier minimum':'1 pallet', 'Reference price per piece':'$2.00 for the advertised pallet-size lot', 'Reference pallet price':'$2,000 for 1,000 pieces; not a truckload quote', 'Total truckload quantity':'Not published', 'Pallet count':'Not published', 'Shipping origin':'Hialeah, Florida (Miami area)', 'Shipping terms':'EXW / Ex Works', 'Truckload price':'Quote required' } },
  ];
  for (const p of orotex) {
    const url = `https://orotexliquidation.com${p.path}`;
    const page = await (await get(url)).text();
    await writeFile(`tmp/truckload-sources/orotex-${p.key}.html`, page);
    if (!/Truckloads Available|Minimum Purchase: 1 Truckload|Truckload Equivalent/i.test(plain(page))) throw Error(`Truckload eligibility not verified: ${p.key}`);
    const galleryTag = /<div[^>]+class="[^"]*woocommerce-product-gallery[^"]*"[^>]*>/.exec(page);
    const summaryTag = /<div[^>]+class="summary entry-summary[^>]*>/.exec(page);
    const descriptionTag = /<div[^>]+id="tab-description"[^>]*>/.exec(page);
    const parts = [galleryTag,summaryTag,descriptionTag].filter(Boolean).map(match=>blockAt(page,match.index)).join('\n');
    const urls = [...new Set([...parts.matchAll(/(?:src|href|data-src)=["']([^"']+)/g)].map(match=>decode(match[1])).filter(src=>/\/wp-content\/uploads\//.test(src)&&/\.(?:jpg|jpeg|png|webp)(?:\?|$)/i.test(src)&&!/-\d+x\d+\./.test(src)))];
    if (!urls.length) throw Error(`No product photographs: ${p.key}`);
    const images = [];
    for (const photo of urls) images.push(await localImage(photo));
    const delivery = 'EXW (Ex Works), Hialeah, Florida. Freight is not included. Domestic U.S. and international export transport are offered; transport, special handling, duties, customs clearance and destination charges are the purchaser’s responsibility. Confirm terms for the allocation.';
    const description = `${p.detail}\n\nPublished load specifications\n${Object.entries(p.specs).map(([label,value])=>`${label}: ${value}`).join('\n')}\n\nShipping and ordering details\n${delivery}\n\nAvailability and documentation\nImages are examples and may differ from the stock assigned to an order. Inventory changes quickly; confirm current stock, pallet configuration, exact quantities, pricing, allocation-specific photographs or videos and any available manifest before purchase. No itemized manifest or measured weight is publicly supplied. This listing remains a draft until an administrator enters a confirmed full-truckload selling price.`;
    products.push({ supplier:'Orotex', externalSku:p.sku, slug:`orotex-${p.key}-truckload`, url, title:p.title, description, specifications:p.specs, categorySlug:'apparel', priceCents:0, condition:'NEW', conditionText:p.specs.Condition, lotSize:'TRUCKLOAD', palletCount:0, units:0, weightLbs:0, shipsFrom:'Hialeah, Florida', delivery, brand:'', available:0, status:'DRAFT', images:[...new Set(images.map(photo=>photo.src))], imageSources:images, missing:['Confirmed truckload price','Total load quantity','Pallet count','Measured weight','Allocation manifest','Current allocation availability'] });
    console.log(`Saved Orotex draft: ${p.key} (${images.length} local images)`);
  }
  let previous = [];
  try { previous = JSON.parse(await readFile('prisma/truckload-products.json','utf8')).products; } catch (error) { if (error.code !== 'ENOENT') throw error; }
  const combined = [...previous.filter(product => !['Orotex','Liquidation4Sale'].includes(product.supplier)), ...products];
  await writeFile('prisma/truckload-products.json', JSON.stringify({ fetchedAt:new Date().toISOString(), total:combined.length, products:combined },null,2)+'\n');
  console.log(`Prepared ${products.length} truckloads with complete captured specifications and local images. No database records changed.`);
}
main().catch(error=>{console.error(error.message);process.exitCode=1;});
