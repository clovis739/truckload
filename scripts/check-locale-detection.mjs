import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { readFile } from "node:fs/promises";

const require = createRequire(import.meta.url);
const originalNetlify=process.env.NETLIFY;
delete process.env.NETLIFY;
process.env.AUTH_SECRET = "locale-fixture-only-not-a-real-secret";
process.env.FORCE_HTTPS = "0";
delete process.env.MAINTENANCE_MODE;
const { NextRequest } = require("next/server");
const { middleware } = require("../src/middleware.ts");
const { browserLocale, countryFromHeaders, detectedLocale } = require("../src/i18n/detection.ts");
const { languageSwitchHref } = require("../src/i18n/navigation.ts");
let checks = 0;
function equal(actual, expected) { assert.deepEqual(actual, expected); checks++; }
const request = (path, headers = {}, method = "GET") => new NextRequest(`https://shop.example${path}`, { method, headers });
const run = (path, headers = {}, method = "GET") => middleware(request(path, headers, method));
const country = code => ({ "x-site-country": code });
const location = response => response.headers.get("location") ? new URL(response.headers.get("location")) : undefined;

for (const code of ["MX","ES","AR","BO","CL","CO","CR","CU","DO","EC","GQ","GT","HN","NI","PA","PE","PR","PY","SV","UY","VE"]) {
  const response = await run("/checkout?ref=one", country(code));
  equal(response.status,307);
  equal(location(response).pathname,"/es/checkout");
  equal(location(response).search,"?ref=one");
  equal(response.cookies.get("pp_locale").value,"es");
  equal(response.headers.get("cache-control"),"private, no-store");
}
for (const code of ["US","GB","NG","CA","FR","BR"]) {
  const response=await run("/checkout",{...country(code),"accept-language":"es-MX"});
  equal(location(response),undefined);
  equal(response.headers.get("x-middleware-request-x-locale"),"en");
  equal(response.cookies.get("pp_locale").value,"en");
}
equal(browserLocale("fr-FR,es;q=0.8,en;q=0.6"),"es");
equal(browserLocale("es;q=0,en;q=0.5"),"en");
equal(browserLocale("es;q=broken,en;q=0.5"),"en");
equal(browserLocale("ES-mx;q=0.2, en-US;q=0.9"),"en");
equal(browserLocale(null),"en");
equal(browserLocale("de-DE"),"en");
equal(countryFromHeaders(new Headers({"cf-ipcountry":"xx"})),undefined);
equal(detectedLocale(new Headers({"x-site-country":"bad","accept-language":"es"})),"es");
equal(detectedLocale(new Headers({"x-vercel-ip-country":"mx"})),"es");
equal(detectedLocale(new Headers({"cf-ipcountry":"ES"})),"es");
equal(location(await run("/",{"accept-language":"es-MX"})).pathname,"/es");
equal(location(await run("/",{...country("MX"),cookie:"pp_locale=en"})),undefined);
equal(location(await run("/lots",{...country("US"),cookie:"pp_locale=es"})).pathname,"/es/lots");
equal(location(await run("/checkout",{...country("MX"),cookie:"pp_locale=invalid"})).pathname,"/es/checkout");

const spanish = await run("/es/checkout",{...country("US"),cookie:"pp_locale=en","x-locale":"en"});
equal(location(spanish),undefined);
equal(new URL(spanish.headers.get("x-middleware-rewrite")).pathname,"/checkout");
equal(spanish.headers.get("x-middleware-request-x-locale"),"es");
equal(spanish.cookies.get("pp_locale").value,"es");
const english = await run("/es/checkout?lang=en&promo=ONE",{...country("MX"),cookie:"pp_locale=es"});
equal(location(english).pathname,"/checkout");
equal(location(english).search,"?promo=ONE");
equal(english.cookies.get("pp_locale").value,"en");
equal(english.cookies.get("pp_locale").secure,true);
equal(location(await run("/checkout?lang=es&promo=ONE",country("US"))).search,"?promo=ONE");
equal(languageSwitchHref("en","/es/lots","?q=home&page=2&lang=es"),"/lots?q=home&page=2&lang=en");
equal(languageSwitchHref("es","/lots","?q=home&page=2"),"/es/lots?q=home&page=2&lang=es");

for (const headers of [{"user-agent":"Googlebot"},{"next-router-prefetch":"1"},{purpose:"prefetch"},{"sec-purpose":"prefetch"}]) {
  const response=await run("/checkout",{...country("MX"),...headers});
  equal(location(response),undefined);
  equal(response.cookies.has("pp_locale"),false);
}
for (const method of ["POST","HEAD"]) {
  const response=await run("/checkout",country("MX"),method);
  equal(location(response),undefined);
  equal(response.cookies.has("pp_locale"),false);
}
equal(location(await run("/checkout",{...country("MX"),"next-action":"fixture"},"POST")),undefined);
equal((await run("/dashboard",country("MX"))).status,404);
equal(new URL((await run("/dashboard",country("MX"))).headers.get("x-middleware-rewrite")).pathname,"/__not-found");
for(const path of ["/api/example","/sitemap.xml","/media/lib/example.webp"]) {
  const response=await run(path,country("MX"));
  equal(location(response),undefined);
  equal(response.cookies.has("pp_locale"),false);
}
equal(location(await run("/orders",{...country("MX"),cookie:"pp_locale=en"})).pathname,"/login");
equal(location(await run("/es/orders",country("US"))).pathname,"/es/login");

// Test the actual Netlify edge handler with platform geo fixtures, without an external IP lookup.
let source=await readFile(new URL("../netlify/edge-functions/language-detection.js",import.meta.url),"utf8");
for(const file of ["config","detection"]) source=source.replace(`../../src/i18n/${file}.ts`,new URL(`../src/i18n/${file}.ts`,import.meta.url).href);
const {default:edge}=await import(`data:text/javascript;base64,${Buffer.from(source).toString("base64")}`);
let forwarded;
const context={geo:{country:{code:"MX"}},next:async value=>{forwarded=value;return new Response("ok");}};
await edge(new Request("https://shop.example/checkout",{headers:{"x-site-country":"US",cookie:"pp_locale=en"}}),context);
equal(forwarded.headers.get("x-site-country"),"MX");
equal(forwarded.headers.get("cookie"),"pp_locale=en");
await edge(new Request("https://shop.example/",{headers:{"x-site-country":"MX"}}),{...context,geo:undefined});
equal(forwarded.headers.has("x-site-country"),false);
await edge(new Request("https://shop.example/checkout",{method:"POST",body:"fixture=unchanged",duplex:"half"}),context);
equal(await forwarded.text(),"fixture=unchanged");

// Framework middleware runs first on Netlify. Verify the real two-stage chain, including rewrites.
process.env.NETLIFY="true";
async function netlifyChain(path,geo,headers={}) {
  const response=await run(path,headers);
  if(location(response)) return response;
  const forwardedHeaders=new Headers(headers);
  for(const [key,value] of response.headers) if(key.startsWith('x-middleware-request-')) forwardedHeaders.set(key.slice('x-middleware-request-'.length),value);
  const rewritten=response.headers.get('x-middleware-rewrite') ?? `https://shop.example${path}`;
  return edge(new Request(rewritten,{headers:forwardedHeaders}),{...context,geo});
}
const deferred=await run('/checkout',{'accept-language':'es-MX'});
equal(location(deferred),undefined);
equal(deferred.cookies.has('pp_locale'),false);
const mx=await netlifyChain('/checkout?ref=one',{country:{code:'MX'}},{'accept-language':'en-US'});
equal(location(mx).pathname,'/es/checkout');
equal(location(mx).search,'?ref=one');
equal(mx.headers.get('cache-control'),'private, no-store');
equal(mx.headers.get('set-cookie').includes('pp_locale=es'),true);
const us=await netlifyChain('/checkout',{country:{code:'US'}},{'accept-language':'es-MX'});
equal(us.status,200);
equal(us.headers.get('set-cookie').includes('pp_locale=en'),true);
equal(location(await netlifyChain('/checkout',{country:{code:'MX'}},{cookie:'pp_locale=en'})),undefined);
equal(location(await netlifyChain('/checkout',undefined,{'accept-language':'es'})).pathname,'/es/checkout');
const explicit=await netlifyChain('/es/checkout',{country:{code:'US'}},{cookie:'pp_locale=en'});
equal(location(explicit),undefined);
equal(forwarded.headers.get('x-locale'),'es');
equal(forwarded.headers.get('x-site-language-path'),'/es/checkout');
equal(location(await netlifyChain('/es/checkout?lang=en',{country:{code:'MX'}})).pathname,'/checkout');
for(const headers of [{'user-agent':'Googlebot'},{'next-router-prefetch':'1'}]) equal(location(await netlifyChain('/checkout',{country:{code:'MX'}},headers)),undefined);
equal(location(await netlifyChain('/api/example',{country:{code:'MX'}})),undefined);
if(originalNetlify===undefined) delete process.env.NETLIFY; else process.env.NETLIFY=originalNetlify;
console.log(`Locale detection: ${checks} checks passed for country selection, browser fallback, explicit choices, cookies, headers, query preservation, bots, prefetch, submissions, protected routes, and the actual Netlify framework/edge processing order. No external IP lookup or live writes.`);
