import { createHash } from "node:crypto";
import { readFileSync, readdirSync, writeFileSync } from "node:fs";
// Only cache built public assets, never runtime URLs, requests or imports.
const files = readdirSync("dist", { recursive: true })
  .map((p) => "/" + p.replaceAll("\\", "/"))
  .filter(
    (p) =>
      /^\/(assets\/|data\/|districts\/|[^/]+$)/.test(p) &&
      /\.(?:webp|png|svg|woff2?|css|js|txt|json|webmanifest|html)$/.test(p) &&
      p !== "/sw.js",
  )
  .sort();
const hash = createHash("sha256");
for (const path of files) hash.update(path).update(readFileSync("dist" + path));
const id = "cm-public-" + hash.digest("hex").slice(0, 20);
writeFileSync(
  "dist/sw.js",
  `
const id=${JSON.stringify(id)}, files=${JSON.stringify(files)}
self.addEventListener("install",event=>event.waitUntil((async()=>{
 const cache=await caches.open(id)
 await cache.addAll(files.map(path=>new Request(path,{cache:"reload",credentials:"omit"})))
})()))
self.addEventListener("activate",event=>event.waitUntil((async()=>{
 for(const key of await caches.keys())if(key.startsWith("cm-public-")&&key!==id)await caches.delete(key)
 await self.clients.claim()
})()))
self.addEventListener("fetch",event=>{
 const url=new URL(event.request.url)
 if(url.origin!==location.origin||event.request.method!=="GET")return
 const page=event.request.mode==="navigate"&&["/","/workspace","/index.html"].includes(url.pathname)
 if(!page&&(url.search||!files.includes(url.pathname)))return
 const path=page?"/index.html":url.pathname
 event.respondWith(caches.open(id).then(cache=>cache.match(path)).then(response=>response||fetch(event.request)))
})
`,
);
console.log("Offline public files", files.length, id);
