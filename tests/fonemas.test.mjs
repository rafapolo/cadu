// O fonemizador tem de falar a língua em que a voz foi treinada: nada de símbolo que não esteja na
// contagem de fonemas do treino (phoneme_counts). Foi assim que um espeak antigo estragou a pronúncia.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import criarEspeak from "../public/vendor/espeak/espeak.mjs";
import { criarFonemizador, separarFonemas, trocarSons, paraIds } from "../public/fonemas.js";

const pub = new URL("../public/", import.meta.url);
const cfg = JSON.parse(readFileSync(new URL("models/cadu.json", pub), "utf8"));
const wasm = await WebAssembly.compile(readFileSync(new URL("vendor/espeak/espeak.wasm", pub)));
const fonemizar = await criarFonemizador(criarEspeak, wasm, cfg);
const cru = await criarFonemizador(criarEspeak, wasm, cfg, { cru: true }); // como no treino

// Saída do piper-tts 1.9.2 (o espeak-ng do treino) para as mesmas frases.
for (const [frase, ipa] of [
  ["a cozinha monitora a folia", "a kˌozˈiɲɐ mˌonitˈoɾɐ a fˌolˈiʲɐ"],
  ["ela copia e combina", "ˈɛlɐ kˌopˈiʲɐ i kˌõmbˈinɐ"],
  ["muito tempo", "mˈũɪ̃tʊ tˈẽmpʊ"],
  ["IBGE e SUS", "ˌibˌeʒˌeˈɛ i sˈus"],
]) test(`fonemas: ${frase}`, () => assert.equal(cru(frase).join(""), ipa.normalize("NFD")));

test("só usa fonemas que a voz conhece do treino", () => {
  const texto = "Muitas vezes o pessoal da cozinha prepara pães, queijos e linguiça; alguém monitora? Não! Trabalhei vinte e duas horas: "
    + "o exercício excêntrico, a água gelada, o fôlego, a tia, o dia, o show, o carro, a chuva, o guarda e o mouse.";
  const fora = [...new Set(fonemizar(texto))].filter(p => !(p in cfg.phoneme_counts));
  assert.deepEqual(fora, []);
});

test("toda frase chega à voz com um fim que ela conhece do treino", () => {
  for (const f of ["Título sem ponto", "Bom…", "Sei lá...", "item\n"]) assert.equal(fonemizar(f).at(-1), ".", f);
});

test("os acertos de pronúncia só usam fonemas do treino", () => {
  const texto = "A sede da empresa, a meta, duas colheres de sopa, uma forma de bolo, o iPhone, o iPad, o iFood, o smartphone, o LinkedIn, o bluetooth e o Team Brasil.";
  assert.deepEqual([...new Set(fonemizar(texto))].filter(p => !(p in cfg.phoneme_counts)), []);
});

test("sons que o treino não tem viram o mais próximo que ele tem", () => {
  const texto = "Niterói. Isso dói. Os lençóis do herói. A joia. Rock, Harry, trailer, Hollywood, South Park, the, first, girl, golf, rouge, flush, Carl.";
  assert.deepEqual([...new Set(fonemizar(texto))].filter(p => (cfg.phoneme_counts[p] ?? 0) < 25 && !/[?!]/.test(p)), []);
  assert.match(fonemizar("Niterói").join("|"), /ˈ\|ɔ\|j\|\.$/);
  assert.match(fonemizar("Isso dói muito").join("|"), /ˈ\|ɔ\|i\| /);
  assert.deepEqual(trocarSons(["t", "ˈ", "ɹ", "a", "ɹ", "i"]), ["t", "ˈ", "ɾ", "a", "x", "i"]);
});

test("o r de fim de sílaba é o carioca, e entre vogais continua leve", () => {
  const f = t => fonemizar(t).join("").replace(/[ˈˌ]/g, "");
  assert.match(f("porta"), /pɔxxtɐ/);
  assert.match(f("argila"), /axxʒilɐ/);
  assert.match(f("Por favor."), /^pox favoɾ\.$/);
  assert.match(f("falar com ela"), /falax k/);
  assert.match(f("falar alto"), /falaɾ a/);
  assert.match(f("caro trem"), /kaɾʊ tɾe/);
});

test("o l depois de consoante sai claro, com um espaço antes, senão a voz o engole", () => {
  const f = t => fonemizar(t).join("").replace(/[ˈˌ]/g, "");
  assert.match(f("placar"), /p lak/); assert.match(f("fluminense"), /^f lu/); assert.match(f("Eslovênia"), /ez lo/);
  assert.match(f("alto lar"), /aʊtʊ laɾ/);
  assert.match(f("pedra"), /pɛdɾɾɐ/); assert.match(f("Acre"), /akɾɾɪ/); assert.match(f("ladrão"), /ladɾɐ/);
  assert.match(f("faltou"), /^fawt/); assert.match(f("alto"), /^aʊt/);
  for (const t of ["500", "1.500", "quinhentas"]) assert.match(f(t), /kiniʲe/, t);
});

test("ditongos viram um símbolo só e o til é separado", () => {
  assert.deepEqual(separarFonemas("meɪ̃ (en)aʊ", [["e", "ɪ"], ["a", "ʊ"]]), ["m", "eɪ", "\u0303", " ", "aʊ"]);
});

test("a mesma instância serve para várias frases", () => {
  const a = fonemizar("Bom dia.");
  fonemizar("Outra frase qualquer, bem mais longa, só para mudar o estado.");
  assert.deepEqual(fonemizar("Bom dia."), a);
  assert.ok(paraIds(a, cfg.phoneme_id_map).length > a.length);
});
