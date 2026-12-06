const CACHE='meow-clones-release-5.5.0-01';
const files=['./art-bank.js','./index.html','./pretest.html','./firebase-online.js','./clone-puzzle.js','./paw-cipher.js','./supporter.js','./boutique.mjs','./signal-grid.mjs','./arcade.css','./firebase-sdk.js','./manifest.json','./pretest-manifest.json','./icon.svg','./icon-192.png','./icon-512.png'];
const assetURLs=new Set(files.map(file=>new URL(file,self.registration.scope).href));
self.addEventListener('install',event=>{
  event.waitUntil(caches.open(CACHE).then(cache=>cache.addAll(files)).then(()=>self.skipWaiting()));
});
self.addEventListener('activate',event=>{
  event.waitUntil(caches.keys().then(keys=>Promise.all(keys.filter(key=>key!==CACHE&&(key.startsWith('meow-clones-release-')||key==='meow-alibi-static-v1')).map(key=>caches.delete(key)))).then(()=>self.clients.claim()));
});
self.addEventListener('fetch',event=>{
  const request=event.request;
  if(request.method!=='GET')return;
  const url=new URL(request.url);
  url.search='';
  const home=new URL('./',self.registration.scope).href;
  if(url.href===home)url.pathname+='index.html';
  if(!assetURLs.has(url.href))return;
  event.respondWith(caches.open(CACHE).then(async cache=>(await cache.match(url.href))||fetch(request)));
});
