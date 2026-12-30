import { test } from "node:test";
import assert from "node:assert/strict";
import { masterizar, pausaApos, ritmo, suavizar } from "../public/audio.js";
import { textoDaUrl, urlDaFala } from "../public/cadu.js";

test("pausa cresce com a pontuação final", () => {
  const virgula = pausaApos("primeira parte,"), ponto = pausaApos("Fim."),
        pergunta = pausaApos("Sério?"), reticencias = pausaApos("Bom…");
  assert.ok(virgula < ponto && ponto < pergunta && pergunta < reticencias);
  assert.equal(pausaApos("Sério?  "), pergunta, "ignora espaço no fim");
  assert.equal(pausaApos("!"), pausaApos("Ei!"));
  assert.ok(pausaApos("Fim.\n") > reticencias, "fim de parágrafo pausa mais");
  assert.equal(pausaApos("item sem ponto\n"), pausaApos("Fim.\n"));
});

test("pausa entre frases varia com o tamanho e com a virada de assunto", () => {
  const longa = "Os dados do instituto mostram que a população da cidade cresceu bem mais do que o esperado nos últimos dez anos, com folga e sem surpresa.";
  assert.ok(pausaApos("Sim.", "Vamos.") < pausaApos("Fim."));
  assert.ok(pausaApos(longa, "Vamos.") > pausaApos("Fim."));
  assert.ok(pausaApos("Fim.", "Mas não acabou.") > pausaApos("Fim.", "Masmorra antiga."));
  assert.equal(pausaApos("um,", "mas dois."), pausaApos("um,"), "no meio da frase não muda");
});

test("ritmo desacelera números e siglas, com limite", () => {
  assert.equal(ritmo("Vamos à praia."), 1);
  assert.ok(ritmo("Cresceu vinte e três por cento.") > 1);
  assert.ok(ritmo("IBGE INEP STF TCU CGU PIB mil milhões") <= 1.05);
});

const senoide = (hz, amp, sr = 22050) => Float32Array.from({ length: sr }, (_, i) => amp * Math.sin(2 * Math.PI * hz * i / sr));
const rms = p => Math.sqrt(p.slice(5000, 17000).reduce((s, x) => s + x * x, 0) / 12000);

test("masterizar sobe o volume, abre os agudos, corta o ronco e não estoura", () => {
  const ganho = (hz, amp) => rms(masterizar(senoide(hz, amp), 22050)) / rms(senoide(hz, amp));
  assert.ok(ganho(1000, 0.05) > 2);
  assert.ok(ganho(3500, 0.05) > ganho(1000, 0.05) * 1.2);
  assert.ok(ganho(30, 0.05) < ganho(1000, 0.05) / 3);
  assert.ok(ganho(1000, 0.5) < ganho(1000, 0.05), "comprime o que é forte");
  for (const amp of [0.05, 0.7, 1]) assert.ok(masterizar(senoide(3000, amp), 22050).every(x => Math.abs(x) <= 0.8401));
  assert.deepEqual(masterizar(new Float32Array(100), 22050), new Float32Array(100), "silêncio continua silêncio");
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
  [`?b64=${Buffer.from("Olá meu povo, sotaque maneiro!").toString("base64url")}`, "Olá meu povo, sotaque maneiro!"],
  [`?v=2&b64=${Buffer.from("isso & aquilo? 1+1").toString("base64url")}`, "isso & aquilo? 1+1"],
  ["?b64=%%%", ""],
  ["?b64=_w", ""], // bytes que não são UTF-8 válido
  ["?b64=_w&fala=texto de reserva", "texto de reserva"],
];
for (const [search, esperado] of urls)
  test(`textoDaUrl: ${JSON.stringify(search)}`, () => assert.equal(textoDaUrl(search), esperado));

test("urlDaFala: gera ?b64= e faz ida e volta com textoDaUrl, descartando query e hash antigos", () => {
  for (const texto of ["Olá meu povo!", "1 + 1 = 2 & 50% off? #sim", "linha 1\nlinha 2", "R$ 3,50 às 14h30.", "emoji 🎤 ok"]) {
    const url = urlDaFala(texto, "https://rafapolo.github.io/cadu/?fala=velho&x=1#ancora");
    assert.match(url, /^https:\/\/rafapolo\.github\.io\/cadu\/\?b64=[A-Za-z0-9_-]+$/);
    assert.equal(url.split("b64=")[1], Buffer.from(texto).toString("base64url"));
    assert.equal(textoDaUrl(new URL(url).search), texto);
  }
});
