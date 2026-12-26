"use strict";

const CACHE = "mova-shell-dev" + "-party3";
const APP_ENTRY = "./Beta_Mova.html";
const OFFLINE_PAGE = "./offline.html";
const APP_SHELL = [
  APP_ENTRY, OFFLINE_PAGE, "./mova-config.js", "./supabase-2.121.0.js",
  "./assets/mova.css", "./assets/boot.js", "./assets/media.js", "./assets/app.js",
  "./mova.webmanifest", "./mova-drop.svg", "./mova-icon-192.png",
  "./mova-icon-512.png", "./gosma.png",
];
const scope = new URL(self.registration.scope);
const shellURLs = new Set(APP_SHELL.map((asset) => new URL(asset, scope).href));

self.addEventListener("install", (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    await cache.addAll([...shellURLs].map((url) => new Request(url, { cache: "reload" })));
    await self.skipWaiting();
  })());
});

self.addEventListener("activate", (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter((key) => key.startsWith("mova-shell-") && key !== CACHE)
      .map((key) => caches.delete(key)));
    await self.clients.claim();
  })());
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== scope.origin) return;
  if (request.mode === "navigate") {
    const entry = [scope.pathname, new URL("./index.html", scope).pathname,
      new URL(APP_ENTRY, scope).pathname].includes(url.pathname);
    event.respondWith((async () => {
      const cache = await caches.open(CACHE);
      if (entry) {
        const page = await cache.match(new URL(APP_ENTRY, scope).href);
        if (page) return page;
      }
      try {
        return await fetch(request);
      } catch {
        return await cache.match(new URL(OFFLINE_PAGE, scope).href) ||
          new Response("Você está sem conexão.", { status: 503 });
      }
    })());
  } else if (shellURLs.has(url.href)) {
    event.respondWith((async () => {
      const cache = await caches.open(CACHE);
      return await cache.match(request) || fetch(request);
    })());
  }
});
