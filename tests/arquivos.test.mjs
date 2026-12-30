import { test } from "node:test";
import assert from "node:assert/strict";
import { createHash } from "node:crypto";
import { readFileSync, statSync, writeFileSync } from "node:fs";
import { ARQUIVOS, TOTAL } from "../public/arquivos.js";

test("tamanhos do manifesto batem com os arquivos de public/ (senão o % de carregamento erra)", () => {
  for (const { caminho, bytes } of ARQUIVOS)
    assert.equal(statSync(new URL(`../public/${caminho}`, import.meta.url)).size, bytes, caminho);
  assert.equal(TOTAL, ARQUIVOS.reduce((s, a) => s + a.bytes, 0));
});

test("dist/cadu.html junta os módulos num script só: nenhum nome de topo pode se repetir", () => {
  const ler = p => readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
  const pagina = ler("scripts/arquivo_template.html").split('<script type="module">')[1];
  const vistos = new Map();
  for (const [nome, codigo] of [["template", pagina], ...["normalizar", "pronuncia", "fonemas", "audio"].map(m => [m, ler(`public/${m}.js`)])])
    for (const linha of codigo.split("\n")) {
      if (!/^(export )?(async )?(const|let|var|function|class)\b/.test(linha)) continue;
      // "const a = …, B = …": o 1º nome e os seguintes em maiúsculas, que é como as constantes são escritas aqui
      const nomes = [linha.match(/(?:const|let|var|function|class)\s+([\w$]+)/)?.[1], ...[...linha.matchAll(/, ([A-Z][A-Z_]+) = /g)].map(m => m[1])];
      for (const n of nomes.filter(Boolean)) {
        assert.ok(!vistos.has(n), `"${n}" existe em ${vistos.get(n)} e em ${nome}`);
        vistos.set(n, nome);
      }
    }
});

test("arquivo baixado mudou → CACHE do worker também: senão quem já visitou fica com a cópia antiga", () => {
  const h = createHash("sha256");
  for (const { caminho } of ARQUIVOS) h.update(readFileSync(new URL(`../public/${caminho}`, import.meta.url)));
  const agora = { cache: readFileSync(new URL("../public/cadu-worker.js", import.meta.url), "utf8").match(/CACHE = "(cadu-v\d+)"/)[1], sha256: h.digest("hex") };
  const arq = new URL("./ouro/cache.json", import.meta.url), antes = JSON.parse(readFileSync(arq, "utf8"));
  // o tamanho não basta: o modelo arredondado de dezembro tem exatamente os bytes do anterior
  if (agora.sha256 !== antes.sha256) assert.notEqual(agora.cache, antes.cache, "suba CACHE em public/cadu-worker.js");
  if (process.env.ATUALIZAR) return writeFileSync(arq, JSON.stringify(agora, null, 2) + "\n");
  assert.deepEqual(agora, antes, "npm run ouro regrava tests/ouro/cache.json");
});

test("navegador, CLI e arquivo único dão o mesmo acabamento ao som", () => {
  for (const p of ["public/cadu-worker.js", "bin/cadu.mjs", "scripts/arquivo_template.html"]) {
    const s = readFileSync(new URL(`../${p}`, import.meta.url), "utf8");
    for (const f of ["normalizar", "masterizar", "suavizar", "ritmo", "pausaApos"])
      if (!(p.includes("worker") && /normalizar|pausaApos/.test(f))) assert.match(s, new RegExp(`\\b${f}\\(`), `${p} não chama ${f}`);
  }
  assert.match(readFileSync(new URL("../public/cadu.js", import.meta.url), "utf8"), /pausaApos\([^)]+\], [^)]+\]\)/);
});

test("a página pré-carrega todos os módulos que ela e o worker importam", () => {
  const pub = new URL("../public/", import.meta.url), html = readFileSync(new URL("index.html", pub), "utf8");
  const pre = new Set([...html.matchAll(/rel="modulepreload" href="\.\/([^"]+)"/g)].map(m => m[1])), falta = [], fila = ["cadu.js", "cadu-worker.js"], vistos = new Set();
  for (const f of fila) {
    if (vistos.has(f)) continue;
    vistos.add(f);
    if (!pre.has(f)) falta.push(f);
    if (!f.startsWith("vendor/")) for (const m of readFileSync(new URL(f, pub), "utf8").matchAll(/^(?:import|export) .*from "\.\/([^"]+)"/gm)) fila.push(m[1]);
  }
  assert.deepEqual(falta, []);
  for (const f of pre) statSync(new URL(f, pub));
});
