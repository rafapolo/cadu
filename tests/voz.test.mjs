// Gera áudio de verdade e mede o som: estouro, volume, silêncio, duração. São os defeitos que o ouvido
// pega na hora e que os testes de texto não veem.
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as ort from "onnxruntime-node";
import criarEspeak from "../public/vendor/espeak/espeak.mjs";
import { criarFonemizador, paraIds } from "../public/fonemas.js";
import { masterizar, ritmo, suavizar } from "../public/audio.js";

const pub = new URL("../public/", import.meta.url), ler = p => readFileSync(new URL(p, pub));
const cfg = JSON.parse(ler("models/cadu.json")), sr = cfg.audio.sample_rate;
const fonemizar = await criarFonemizador(criarEspeak, await WebAssembly.compile(ler("vendor/espeak/espeak.wasm")), cfg);
const sessao = await ort.InferenceSession.create(ler("models/cadu-int8.onnx"));

async function gerar(frase) {
  const ids = paraIds(fonemizar(frase), cfg.phoneme_id_map);
  const out = await sessao.run({
    input: new ort.Tensor("int64", BigInt64Array.from(ids, BigInt), [1, ids.length]),
    input_lengths: new ort.Tensor("int64", BigInt64Array.of(BigInt(ids.length)), [1]),
    scales: new ort.Tensor("float32", Float32Array.of(0, cfg.inference.length_scale * ritmo(frase), 0), [3]), // sem sorteio
  });
  return suavizar(masterizar(out.output.data, sr), sr);
}

for (const frase of ["Por favor.", "Isso dói.", "Vou para a escola e depois para casa.", "Segundo o IBGE, a população das UFs cresceu vinte por cento.",
  "O MCMV, o IGP-M e o CNES."])
  test(`som: ${frase}`, async () => {
    const pcm = await gerar(frase), pico = pcm.reduce((m, x) => Math.max(m, Math.abs(x)), 0);
    const db = 10 * Math.log10(pcm.reduce((s, x) => s + x * x, 0) / pcm.length);
    const porFonema = pcm.length / sr / fonemizar(frase).length;
    assert.ok(pcm.every(Number.isFinite));
    assert.ok(pico > 0.3 && pico <= 0.8401, `pico ${pico}`);
    assert.ok(db > -24 && db < -13, `volume ${db.toFixed(1)} dB`);
    assert.ok(porFonema > 0.03 && porFonema < 0.13, `${(porFonema * 1000).toFixed(0)} ms por fonema`);
    assert.ok(Math.abs(pcm[0]) < 0.01 && Math.abs(pcm.at(-1)) < 0.01, "estalo na borda");
  });
