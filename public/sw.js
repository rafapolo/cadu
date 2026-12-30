// Service worker do cadu:
// - adiciona COOP/COEP às respostas → crossOriginIsolated → onnxruntime multithread mesmo em
//   hospedagem estática sem headers próprios (ex.: GitHub Pages);
// - guarda tudo no Cache API → funciona offline depois da 1ª visita.
// Arquivos pesados (.onnx/.wasm/.data) vêm do cache primeiro; o resto vem da rede primeiro,
// para que uma nova versão do site apareça sem precisar limpar o cache.
const CACHE = "cadu-sw-v4";

self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", e => e.waitUntil((async () => {
  for (const nome of await caches.keys()) if (nome.startsWith("cadu-sw-") && nome !== CACHE) await caches.delete(nome);
  await self.clients.claim();
})()));

self.addEventListener("fetch", e => {
  const req = e.request;
  if (req.method !== "GET" || new URL(req.url).origin !== location.origin) return;
  e.respondWith(responder(req));
});

async function responder(req) {
  const pesado = /\.(onnx|wasm|data)$/.test(new URL(req.url).pathname);
  let r = pesado ? await caches.match(req, { ignoreSearch: true }) : null;
  if (!r) {
    try {
      r = await fetch(req);
      if (r.ok) { const c = r.clone(); caches.open(CACHE).then(cache => cache.put(req, c)); }
    } catch (erro) {
      r = await caches.match(req, { ignoreSearch: true });
      if (!r) throw erro;
    }
  }
  return isolar(r);
}

function isolar(r) {
  if (r.status === 0) return r; // opaca: não dá para mexer nos headers
  const h = new Headers(r.headers);
  h.set("Cross-Origin-Opener-Policy", "same-origin");
  h.set("Cross-Origin-Embedder-Policy", "require-corp");
  h.set("Cross-Origin-Resource-Policy", "same-origin");
  // 304 e afins não podem ter corpo: o Safari recusa a resposta e o worker não carrega
  return new Response([204, 205, 304].includes(r.status) ? null : r.body, { status: r.status, statusText: r.statusText, headers: h });
}
