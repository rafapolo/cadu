import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, statSync } from "node:fs";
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
