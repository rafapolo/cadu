// O service worker roda aqui com self/caches/fetch falsos, só para conferir a resposta que ele remonta.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const codigo = readFileSync(new URL("../public/sw.js", import.meta.url), "utf8");

async function pedir(resposta) {
  let aoBuscar;
  const self = { addEventListener: (tipo, f) => { if (tipo === "fetch") aoBuscar = f; } };
  const caches = { match: async () => null, open: async () => ({ put: async () => {} }) };
  new Function("self", "caches", "fetch", "location", codigo)(self, caches, async () => resposta, { origin: "http://x" });
  let saida;
  aoBuscar({ request: { method: "GET", url: "http://x/cadu-worker.js" }, respondWith: r => { saida = r; } });
  return saida;
}

test("sw: resposta ganha COOP/COEP e mantém o corpo", async () => {
  const r = await pedir(new Response("oi", { status: 200 }));
  assert.equal(await r.text(), "oi");
  assert.equal(r.headers.get("Cross-Origin-Opener-Policy"), "same-origin");
  assert.equal(r.headers.get("Cross-Origin-Embedder-Policy"), "require-corp");
});

test("sw: 304 é repassado sem corpo (o Safari entrega um, e remontá-lo com corpo dá erro)", async () => {
  const r304 = { status: 304, ok: false, statusText: "", headers: new Headers({ ETag: "a" }), body: new Response("").body };
  const r = await pedir(r304);
  assert.equal(r.status, 304);
  assert.equal(r.body, null);
});
