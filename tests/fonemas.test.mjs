// O fonemizador tem de falar a língua em que a voz foi treinada: nada de símbolo que não esteja na
// contagem de fonemas do treino (phoneme_counts). Foi assim que um espeak antigo estragou a pronúncia.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import criarEspeak from "../public/vendor/espeak/espeak.mjs";
import { criarFonemizador, separarFonemas, paraIds } from "../public/fonemas.js";

const pub = new URL("../public/", import.meta.url);
const cfg = JSON.parse(readFileSync(new URL("models/cadu.json", pub), "utf8"));
const fonemizar = await criarFonemizador(criarEspeak, await WebAssembly.compile(readFileSync(new URL("vendor/espeak/espeak.wasm", pub))), cfg);

// Saída do piper-tts 1.9.2 (o espeak-ng do treino) para as mesmas frases.
for (const [frase, ipa] of [
  ["a cozinha monitora a folia", "a kˌozˈiɲɐ mˌonitˈoɾɐ a fˌolˈiʲɐ"],
  ["ela copia e combina", "ˈɛlɐ kˌopˈiʲɐ i kˌõmbˈinɐ"],
  ["muito tempo", "mˈũɪ̃tʊ tˈẽmpʊ"],
  ["IBGE e SUS", "ˌibˌeʒˌeˈɛ i sˈus"],
]) test(`fonemas: ${frase}`, () => assert.equal(fonemizar(frase).join(""), ipa.normalize("NFD")));

test("só usa fonemas que a voz conhece do treino", () => {
  const texto = "Muitas vezes o pessoal da cozinha prepara pães, queijos e linguiça; alguém monitora? Não! Trabalhei vinte e duas horas: "
    + "o exercício excêntrico, a água gelada, o fôlego, a tia, o dia, o show, o carro, a chuva, o guarda e o mouse.";
  const fora = [...new Set(fonemizar(texto))].filter(p => !(p in cfg.phoneme_counts));
  assert.deepEqual(fora, []);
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
