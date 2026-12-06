#!/usr/bin/env node
// cadu no terminal: mesmo modelo, fonemizador e normalizador do navegador; inferência nativa (onnxruntime-node).
//
//   node bin/cadu.mjs "Olá! Tudo bem?"              # fala (afplay/aplay/paplay/ffplay)
//   node bin/cadu.mjs -v 1.3 -o saida.mp3 "Texto"   # grava MP3
//   echo "Texto" | node bin/cadu.mjs                # lê da entrada padrão
import { readFileSync, writeFileSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir, cpus } from "node:os";
import { join } from "node:path";
import { spawnSync } from "node:child_process";
import { parseArgs } from "node:util";
import * as ort from "onnxruntime-node";
import { Mp3Encoder } from "@breezystack/lamejs";
import { pausaApos, suavizar } from "../public/audio.js";

const pub = new URL("../public/", import.meta.url);
const arq = p => new URL(p, pub);

const { values: op, positionals } = parseArgs({ allowPositionals: true, options: {
  saida: { type: "string", short: "o" },
  velocidade: { type: "string", short: "v", default: "1" },
  bitrate: { type: "string", short: "b", default: "64" },
  ajuda: { type: "boolean", short: "h" },
} });
if (op.ajuda) {
  console.log(`uso: cadu [-v velocidade] [-o saida.mp3] [-b kbps] [texto]   (sem texto: lê a entrada padrão)
  -v, --velocidade  0.7–1.5 (padrão 1)
  -o, --saida       grava MP3 em vez de tocar
  -b, --bitrate     kbps do MP3 (padrão 64; voz mono 22 kHz)`);
  process.exit(0);
}
const texto = positionals.length ? positionals.join(" ") : readFileSync(0, "utf8");
const velocidade = +op.velocidade;
if (!texto.trim()) { console.error("cadu: texto vazio"); process.exit(1); }
if (!(velocidade >= 0.5 && velocidade <= 2)) { console.error("cadu: velocidade inválida"); process.exit(1); }

const { normalizar, dividirFrases } = await import(arq("normalizar.js"));
// A cola do emscripten é um ES module para o navegador, mas no Node usa require/__dirname:
// roda o mesmo código como função CommonJS.
const createPiperPhonemize = new Function("require", "__dirname", "__filename",
  readFileSync(arq("vendor/piper/piper_phonemize_ptbr.mjs"), "utf8").replace(/export default createPiperPhonemize;\s*$/, "")
  + "\nreturn createPiperPhonemize;")((await import("node:module")).createRequire(import.meta.url), "/", "/piper.js");

const cfg = JSON.parse(readFileSync(arq("models/cadu.json"), "utf8"));
const sessao = await ort.InferenceSession.create(readFileSync(arq("models/cadu-int8.onnx")),
  { intraOpNumThreads: Math.min(4, cpus().length), graphOptimizationLevel: "all" });

const wasmFon = await WebAssembly.compile(readFileSync(arq("vendor/piper/piper_phonemize.wasm")));
const dadosFon = readFileSync(arq("vendor/piper/piper_phonemize_ptbr.data"));
const fonemizar = frases => new Promise((resolve, reject) => {
  const saida = [];
  createPiperPhonemize({
    instantiateWasm: (imports, ok) => { WebAssembly.instantiate(wasmFon, imports).then(i => ok(i, wasmFon)); return {}; },
    getPreloadedPackage: () => dadosFon.buffer.slice(dadosFon.byteOffset, dadosFon.byteOffset + dadosFon.byteLength),
    print: linha => { saida.push(JSON.parse(linha).phonemes); if (saida.length === frases.length) resolve(saida); },
    printErr: () => {},
  }).then(m => m.callMain(["-l", cfg.espeak.voice, "--input",
    JSON.stringify(frases.map(text => ({ text }))), "--espeak_data", "/espeak-ng-data"])).catch(reject);
});

const mapa = cfg.phoneme_id_map;
const paraIds = fonemas => {
  const ids = [...mapa["^"], ...mapa["_"]];
  for (const p of fonemas) if (mapa[p]) ids.push(...mapa[p], ...mapa["_"]);
  return [...ids, ...mapa["$"]];
};

const sr = cfg.audio.sample_rate;
const frases = dividirFrases(normalizar(texto));
const escala = cfg.inference.length_scale / velocidade;
const partes = [];
for (const [i, fonemas] of (await fonemizar(frases)).entries()) {
  const ids = paraIds(fonemas);
  const out = await sessao.run({
    input: new ort.Tensor("int64", BigInt64Array.from(ids, BigInt), [1, ids.length]),
    input_lengths: new ort.Tensor("int64", BigInt64Array.of(BigInt(ids.length)), [1]),
    scales: new ort.Tensor("float32", Float32Array.of(cfg.inference.noise_scale, escala, cfg.inference.noise_w), [3]),
  });
  partes.push(suavizar(out.output.data, sr));
  if (i < frases.length - 1) partes.push(new Float32Array(Math.round(sr * pausaApos(frases[i]) / velocidade)));
}

// PCM 16 bits mono
const pcm = new Int16Array(partes.reduce((s, p) => s + p.length, 0));
let o = 0;
for (const p of partes) for (const x of p) pcm[o++] = Math.round(Math.max(-1, Math.min(1, x)) * 32767);

if (op.saida) {
  const mp3 = new Mp3Encoder(1, sr, +op.bitrate || 64), blocos = [];
  for (let i = 0; i < pcm.length; i += 1152) blocos.push(mp3.encodeBuffer(pcm.subarray(i, i + 1152)));
  blocos.push(mp3.flush());
  writeFileSync(op.saida, Buffer.concat(blocos.map(b => Buffer.from(b.buffer, b.byteOffset, b.byteLength))));
  process.exit(0);
}

// Para tocar, um WAV temporário: todo tocador de terminal (inclusive aplay) entende.
const wav = Buffer.alloc(44 + pcm.byteLength);
wav.write("RIFF", 0); wav.writeUInt32LE(36 + pcm.byteLength, 4); wav.write("WAVEfmt ", 8);
wav.writeUInt32LE(16, 16); wav.writeUInt16LE(1, 20); wav.writeUInt16LE(1, 22);
wav.writeUInt32LE(sr, 24); wav.writeUInt32LE(sr * 2, 28); wav.writeUInt16LE(2, 32); wav.writeUInt16LE(16, 34);
wav.write("data", 36); wav.writeUInt32LE(pcm.byteLength, 40);
Buffer.from(pcm.buffer).copy(wav, 44);
const dir = mkdtempSync(join(tmpdir(), "cadu-")), caminho = join(dir, "fala.wav");
writeFileSync(caminho, wav);
const tocadores = [["afplay", []], ["paplay", []], ["aplay", ["-q"]], ["ffplay", ["-nodisp", "-autoexit", "-loglevel", "quiet"]]];
const tocou = tocadores.some(([cmd, args]) => !spawnSync(cmd, [...args, caminho], { stdio: "inherit" }).error);
rmSync(dir, { recursive: true });
if (!tocou) { console.error("cadu: nenhum tocador encontrado (afplay, paplay, aplay, ffplay); use -o saida.mp3"); process.exit(1); }
process.exit(0);
