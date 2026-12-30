// Retrato de como a voz lê as 3 mil palavras mais comuns, 3 mil dos textos de dados públicos do rodado e as frases
// que já deram problema. Uma regra nova
// de pronúncia quase sempre conserta uma palavra e às vezes estraga outra que ninguém ouviu ("RS" virou "risos",
// "vou para casa" virou "para a casa"). Aqui toda leitura que mudou aparece na hora, antes de gerar áudio.
//
// Mudou de propósito? `npm run ouro` regrava, e o git diff de tests/ouro mostra palavra por palavra o que mudou.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, writeFileSync } from "node:fs";
import criarEspeak from "../public/vendor/espeak/espeak.mjs";
import { criarFonemizador } from "../public/fonemas.js";
import { normalizar } from "../public/normalizar.js";
import { pronunciar, TABELAS } from "../public/pronuncia.js";

const pub = new URL("../public/", import.meta.url), ouro = new URL("./ouro/", import.meta.url);
const cfg = JSON.parse(readFileSync(new URL("models/cadu.json", pub), "utf8"));
const fonemizar = await criarFonemizador(criarEspeak, await WebAssembly.compile(readFileSync(new URL("vendor/espeak/espeak.wasm", pub))), cfg);
const ler = t => fonemizar(normalizar(t)).join("").normalize("NFC");
const linhas = p => readFileSync(new URL(p, ouro), "utf8").split("\n").filter(Boolean);

for (const nome of ["palavras", "rodado", "frases"])
  test(`leituras: ${nome}`, () => {
    const agora = linhas(`${nome}.txt`).map(t => `${t}\t${ler(t)}`);
    if (process.env.ATUALIZAR) return writeFileSync(new URL(`${nome}.tsv`, ouro), agora.join("\n") + "\n");
    const antes = new Set(linhas(`${nome}.tsv`)), mudou = agora.filter(l => !antes.has(l));
    assert.equal(mudou.length, 0, `${mudou.length} leitura(s) mudaram; se foi de propósito, npm run ouro:\n${mudou.slice(0, 20).join("\n")}`);
    assert.equal(agora.length, antes.size);
  });

const entradas = Object.entries(TABELAS).flatMap(([t, d]) => Object.entries(d).map(([de, para]) => [t, de, para]));

test("toda linha das tabelas de pronúncia usa só sons que a voz ouviu bastante no treino", () => {
  const ruins = entradas.flatMap(([t, de]) => {
    const fora = [...new Set(fonemizar(de))].filter(p => (cfg.phoneme_counts[p] ?? 0) < 25 && !/[?!]/.test(p));
    return fora.length ? [`${t}.${de}: ${fora.join(" ")}`] : [];
  });
  assert.deepEqual(ruins, []);
});

test("sigla só vale em maiúsculas: a mesma palavra em minúsculas não muda", () => {
  const outras = new Set([...Object.keys(TABELAS.CONVERSA), "datasus", "mapbiomas"]);
  const mudou = Object.keys(TABELAS.SIGLAS).map(s => s.toLowerCase()).filter(s => !outras.has(s) && pronunciar(s) !== s + ".");
  assert.deepEqual(mudou, []);
});

test("nenhuma sigla das tabelas sobra para o espeak ler como número romano ou soletrar", () => {
  for (const s of Object.keys(TABELAS.SIGLAS)) assert.notEqual(pronunciar(s), s + ".", s);
});
