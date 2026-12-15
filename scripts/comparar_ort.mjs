// Diagnóstico: confere que dois builds do onnxruntime-web geram o mesmo áudio para o modelo do cadu.
// Roda cada build num processo separado, sem ruído (noise_scale = noise_w = 0), e compara as amostras.
//   node scripts/comparar_ort.mjs build/ort-orig public/vendor/ort
import { spawnSync } from "node:child_process";
import { readFileSync, writeFileSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { fileURLToPath, pathToFileURL } from "node:url";
import path from "node:path";

const raiz = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const FRASE = "o dˈoʊtoɾ sˈiwvɐ ʃeɡˈow ˈas katˈoʁzi ˈɔɾas i tɾˈĩtɐ";

if (process.argv[2] === "--gerar") {
  const dir = path.resolve(process.argv[3]), saida = process.argv[4], wasm = process.argv[5] || "ort-wasm-simd-threaded";
  const ort = await import(pathToFileURL(path.join(raiz, "public/vendor/ort-cadu/ort.wasm.min.mjs")));
  ort.env.wasm.numThreads = 1;
  ort.env.wasm.wasmPaths = { mjs: pathToFileURL(path.join(dir, wasm + ".mjs")).href };
  ort.env.wasm.wasmBinary = readFileSync(path.join(dir, wasm + ".wasm"));
  const cfg = JSON.parse(readFileSync(path.join(raiz, "public/models/cadu.json")));
  const mapa = cfg.phoneme_id_map, ids = [...mapa["^"], ...mapa["_"]];
  for (const p of FRASE) if (mapa[p]) ids.push(...mapa[p], ...mapa["_"]);
  ids.push(...mapa["$"]);
  const sessao = await ort.InferenceSession.create(readFileSync(path.join(raiz, "public/models/cadu-int8.onnx")),
    { executionProviders: ["wasm"], graphOptimizationLevel: "all" });
  const t0 = performance.now();
  const out = await sessao.run({
    input: new ort.Tensor("int64", BigInt64Array.from(ids, BigInt), [1, ids.length]),
    input_lengths: new ort.Tensor("int64", BigInt64Array.of(BigInt(ids.length)), [1]),
    scales: new ort.Tensor("float32", Float32Array.of(0, 1, 0), [3]),
  });
  const ms = performance.now() - t0, a = out.output.data;
  writeFileSync(saida, JSON.stringify({ ms, n: a.length, amostras: Buffer.from(a.buffer, a.byteOffset, a.byteLength).toString("base64") }));
  process.exit(0);
}

const gerar = (dir, nome) => {
  const tmp = mkdtempSync(path.join(tmpdir(), "cadu-ort-")), saida = path.join(tmp, "a.json");
  const r = spawnSync(process.execPath, [fileURLToPath(import.meta.url), "--gerar", dir, saida, nome ?? ""], { encoding: "utf8" });
  if (r.status !== 0) throw new Error(`${dir}: ${r.stderr}`);
  const j = JSON.parse(readFileSync(saida, "utf8"));
  rmSync(tmp, { recursive: true });
  const b = Buffer.from(j.amostras, "base64");
  return { ...j, a: new Float32Array(b.buffer, b.byteOffset, b.byteLength / 4) };
};

const [A, B] = [gerar(process.argv[2]), gerar(process.argv[3], process.argv[4])];
let max = 0;
if (A.n === B.n) for (let i = 0; i < A.n; i++) max = Math.max(max, Math.abs(A.a[i] - B.a[i]));
console.log(`A: ${A.n} amostras, ${A.ms.toFixed(0)} ms`);
console.log(`B: ${B.n} amostras, ${B.ms.toFixed(0)} ms`);
console.log(A.n === B.n ? `diferença máxima por amostra: ${max}` : "tamanhos diferentes!");
process.exit(A.n === B.n && max < 1e-4 ? 0 : 1);
