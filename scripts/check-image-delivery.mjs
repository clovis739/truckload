import assert from "node:assert/strict";
import Module, { createRequire } from "node:module";
import { readFile } from "node:fs/promises";

const require = createRequire(import.meta.url);
const original = Module._load;
Module._load = function (name, ...args) {
  if (name === "server-only") return {};
  return original.call(this, name, ...args);
};
const { displayImage, imageSrcSet } = require("../src/lib/mediaUrls.ts");
const { lotImages, parseImages } = require("../src/lib/lotImages.ts");
const { PHOTOS, photoSrc } = require("../src/content/photos.ts");
const { ProductPhoto } = require("../src/components/lot/ProductPhoto.tsx");
const { Photo } = require("../src/components/Photo.tsx");
const React = require("react");
globalThis.React = React;
const { renderToStaticMarkup } = require("react-dom/server");
Module._load = original;
const local = PHOTOS.heroWarehouse.src;
// Admin-uploaded CDN photos remain supported independently of the bundled catalog.
const cdn = 'https://res.cloudinary.com/example/image/upload/v1/truckload/lots/uploaded.jpg';
const lot = { slug: "cdn-test", title: "Test product", images: local };
delete process.env.NEXT_PUBLIC_IMAGE_DELIVERY;
assert.equal(lotImages(lot)[0].src, local, "Product images use our own domain by default");
const optOf = (src, w) => src.replace(/^\/images\/(.+)\.(?:jpe?g|png|webp)$/i, `/images/_opt/${w}/$1.webp`);
for (const photo of Object.values(PHOTOS)) assert.equal(photoSrc(photo), optOf(photo.src, 960), "Stock images use our WebP copies by default");
const localHtml = renderToStaticMarkup(React.createElement(ProductPhoto, { src: local, width: 320, height: 200, alt: "Local product" }));
assert.ok(localHtml.includes(`src="${optOf(local, 480)}"`), "Local images use the smallest WebP copy that fits");
assert.ok(localHtml.includes(`${optOf(local, 480)} 480w`) && localHtml.includes(`${optOf(local, 960)} 960w`), "Local images offer a WebP srcset");
assert.ok(!localHtml.includes("res.cloudinary.com"), "Local delivery does not request the CDN");
process.env.NEXT_PUBLIC_IMAGE_DELIVERY = "cdn";
assert.equal(lotImages(lot)[0].src, local, "Obsolete deployment flags cannot redirect bundled products to Cloudinary");
assert.equal(lotImages(lot)[0].sourceSrc, local);
assert.deepEqual(parseImages(local), [local], "Admin storage and Merchant image validation retain original paths");
assert.equal(lotImages({ ...lot, images: "/images/new-unmapped.webp" })[0].src, "/images/new-unmapped.webp");
const sized = displayImage(cdn, 320);
assert.equal(displayImage(sized, 160), displayImage(cdn, 160), "Thumbnails must replace previous resize layers");
assert.equal(displayImage(displayImage(cdn, 640), 640), displayImage(cdn, 640));
assert.ok(displayImage(cdn, 10000).includes("w_2000"));
assert.ok(!displayImage(cdn, Infinity).includes("w_Infinity"));
assert.equal(displayImage("/images/new.webp", 320), "/images/_opt/480/new.webp");
assert.equal(displayImage("/images/_opt/960/new.webp", 200), "/images/_opt/240/new.webp", "A copy can be re-sized to another copy");
assert.ok(imageSrcSet("/images/_opt/960/new.webp", 960).includes("/images/_opt/480/new.webp 480w"), "Copies still get a srcset");
for (const url of ["blob:test", "https://example.com/image.jpg"]) {
  assert.equal(displayImage(url, 320), url);
  assert.equal(imageSrcSet(url), undefined);
}
const custom = cdn.replace("/upload/", "/upload/c_fill,h_300,w_400/");
assert.ok(displayImage(custom, 160).includes("/c_fill,h_300,w_400/"), "Preserve caller crop transformations");
assert.ok(imageSrcSet(sized, 320).includes("w_160"));
assert.ok(!imageSrcSet(sized, 320).includes("w_640"));
const html = renderToStaticMarkup(React.createElement(ProductPhoto, { src: cdn, width: 320, height: 200, sizes: "320px", alt: "Product" }));
assert.ok(html.includes('srcSet="https://res.cloudinary.com/'));
assert.ok(html.includes('sizes="320px"'));
assert.ok(html.includes('loading="lazy"'));
assert.ok(!html.includes("/_next/image"));
const stock = renderToStaticMarkup(React.createElement(Photo, { photo: PHOTOS.heroWarehouse, width: 800 }));
assert.ok(!stock.includes("https://res.cloudinary.com/"));
assert.ok(!stock.includes("/_next/image"));
for (const photo of Object.values(PHOTOS)) assert.ok(photoSrc(photo).startsWith("/images/"), "Stock images stay local even when a legacy CDN flag is set");
const catalog = JSON.parse(await readFile(new URL('../prisma/owned-catalog.json',import.meta.url),'utf8'));
for(const product of catalog.products){
  const gallery=lotImages(product);
  assert.ok(gallery.length>0);
  for(const photo of gallery)assert.ok(photo.src.startsWith('/images/'),`Nonlocal catalog image: ${product.slug}`);
}
const lighting = JSON.parse(await readFile(new URL("../src/content/photo-lighting.json", import.meta.url), "utf8"));
const corrected = Object.keys(lighting)[0];
if (corrected) assert.ok(renderToStaticMarkup(React.createElement(ProductPhoto, { src: corrected, sourceSrc: corrected })).includes("brightness("), "Preserve existing brightness corrections");
const card = await readFile(new URL("../src/components/LotCard.tsx", import.meta.url), "utf8");
assert.equal((card.match(/<Link/g) ?? []).length, (card.match(/<Link prefetch=\{false\}/g) ?? []).length);
delete process.env.NEXT_PUBLIC_IMAGE_DELIVERY;
console.log(`Image delivery checks passed: all ${catalog.products.length} catalog products and stock images stay local despite legacy CDN flags; responsive HTML, independent admin uploads, transforms, brightness and disabled card prefetch preserved.`);
