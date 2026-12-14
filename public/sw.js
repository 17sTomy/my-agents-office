"use strict";

// Only handle top-level navigation. No chats, project files, events or API calls in caches.
self.addEventListener("install", event => event.waitUntil(self.skipWaiting()));
self.addEventListener("activate", event => event.waitUntil(self.clients.claim()));
self.addEventListener("fetch", event => {
  const { request } = event;
  if (request.method !== "GET" || request.mode !== "navigate") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin || !["/", "/index.html"].includes(url.pathname)) return;
  event.respondWith(fetch(request).catch(() => new Response(`<!doctype html>
    <html lang="es"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
    <title>Mi Oficina · Sin conexión</title>
    <style>
      body{background:#191329;color:#fff4e5;min-height:100dvh;display:grid;place-items:center;margin:0;
           font:16px/1.55 system-ui}main{max-width:27em;padding:2em}p{color:#d6c9df}
      a{display:inline-block;color:#261930;background:#ffcd94;border-radius:.75em;font-weight:650;
        text-decoration:none;padding:.65em 1em}
    </style>
    <main><h1>Mi Oficina</h1><p>El servidor local está apagado. Abrí <strong>Mi Oficina</strong>
    desde el acceso directo del escritorio de Windows para volver a iniciarlo.</p>
    <a href="/">Reintentar</a></main>
    <script>
    const timer = setInterval(async () => {
      if (document.hidden) return;
      try {
        const response = await fetch("/api/health", {cache:"no-store"});
        if ((await response.json()).service === "my-agents-office") {
          clearInterval(timer);
          location.reload();
        }
      } catch {}
    }, 4000);
    </script></html>`, { headers: { "Content-Type": "text/html; charset=utf-8", "Cache-Control": "no-store" } })));
});
