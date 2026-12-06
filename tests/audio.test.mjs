import { test } from "node:test";
import assert from "node:assert/strict";
import { pausaApos, suavizar } from "../public/audio.js";
import { textoDaUrl, urlDaFala } from "../public/cadu.js";

test("pausa cresce com a pontuação final", () => {
  const virgula = pausaApos("primeira parte,"), ponto = pausaApos("Fim."),
        pergunta = pausaApos("Sério?"), reticencias = pausaApos("Bom…");
  assert.ok(virgula < ponto && ponto < pergunta && pergunta < reticencias);
  assert.equal(pausaApos("Sério?  "), pergunta, "ignora espaço no fim");
  assert.equal(pausaApos("!"), pausaApos("Ei!"));
});

test("suavizar zera as bordas e preserva o meio", () => {
  const sr = 1000, pcm = new Float32Array(100).fill(1);
  suavizar(pcm, sr, 10); // 10 amostras de rampa
  assert.equal(pcm[0], 0);
  assert.equal(pcm[99], 0);
  assert.ok(pcm[5] > 0 && pcm[5] < 1);
  assert.ok(pcm.slice(10, 90).every(x => x === 1));
});

test("suavizar em buffer menor que duas rampas não estoura nem inverte", () => {
  const pcm = new Float32Array(5).fill(1);
  suavizar(pcm, 22050, 8);
  assert.ok(pcm.every(x => x >= 0 && x <= 1));
  assert.deepEqual(suavizar(new Float32Array(0), 22050), new Float32Array(0));
});

const urls = [
  ["?fala=Que caralhada foi essa com emoção?", "Que caralhada foi essa com emoção?"],
  ["?fala=Que%20caralhada%20foi%20essa%20com%20emo%C3%A7%C3%A3o%3F", "Que caralhada foi essa com emoção?"],
  ["?fala=bom+dia", "bom dia"],
  ["?fala=isso & aquilo", "isso & aquilo"],
  ["?v=2&fala=depois de outro parâmetro", "depois de outro parâmetro"],
  ["?fala=100% certo", "100% certo"],
  ["?fala=", ""],
  ["?outra=coisa", ""],
  ["", ""],
];
for (const [search, esperado] of urls)
  test(`textoDaUrl: ${JSON.stringify(search)}`, () => assert.equal(textoDaUrl(search), esperado));

test("urlDaFala: ida e volta com textoDaUrl, descartando query e hash antigos", () => {
  for (const texto of ["Olá meu povo!", "1 + 1 = 2 & 50% off? #sim", "linha 1\nlinha 2", "R$ 3,50 às 14h30."]) {
    const url = urlDaFala(texto, "https://rafapolo.github.io/cadu/?fala=velho&x=1#ancora");
    assert.ok(url.startsWith("https://rafapolo.github.io/cadu/?fala="));
    assert.equal(textoDaUrl(new URL(url).search), texto);
  }
});
