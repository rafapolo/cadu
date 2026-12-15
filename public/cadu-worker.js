// Worker do cadu: fonemiza (espeak-ng WASM) e gera áudio (onnxruntime-web) fora da thread principal.
import * as ort from "./vendor/ort-cadu/ort.wasm.min.mjs";
import createPiperPhonemize from "./vendor/piper/piper_phonemize_ptbr.mjs";
import { suavizar } from "./audio.js";
import { ARQUIVOS, TOTAL } from "./arquivos.js";

const base = new URL("./", import.meta.url).href;
// O modelo fica no Cache API. Ao trocar qualquer arquivo baixado (ex.: requantizar o modelo),
// suba esta versão, senão o navegador continua usando a cópia antiga.
const CACHE = "cadu-v4";
caches.keys().then(ks => ks.filter(k => /^cadu-v\d+$/.test(k) && k !== CACHE).forEach(k => caches.delete(k))).catch(() => {});
// Quantas frases gerar à frente da que está tocando: o resto espera, então mudar a velocidade
// ou interromper não joga trabalho fora.
const ADIANTE = 2;
let cfg, sessao, wasmFon, dadosFon, atual = 0, tocando = 0, acordar = null;

const enviar = (msg, transfer) => postMessage(msg, transfer);

// Progresso do carregamento inteiro, em fração de 0 a 1 com marcos: baixar/ler os ARQUIVOS (bytes reais,
// 0 → BAIXAR) e depois as etapas sem progresso próprio (compilar, criar a sessão, aquecer), cada uma com
// o trecho [de, ate] e a duração esperada em ms, para a página avançar o % suavemente enquanto espera.
let BAIXAR = 0.55; // fração do % para os arquivos; vindo todos do cache, quase tudo é preparo (ver iniciar)
let carregado = 0, avisado = 0;
function somar(bytes) {
  carregado += bytes;
  if (carregado - avisado >= 256 * 1024 || carregado >= TOTAL) {
    avisado = carregado;
    const n = Math.min(carregado, TOTAL);
    enviar({ tipo: "progresso", etapa: "baixando", n, total: TOTAL, de: BAIXAR * n / TOTAL, ate: BAIXAR * n / TOTAL, ms: 0 });
  }
}
const etapa = (etapa, de, ate, ms) => enviar({ tipo: "progresso", etapa, de, ate, ms });

async function baixar({ caminho }) {
  const url = base + caminho;
  let cache = null, r = null, doCache = false;
  try { cache = await caches.open(CACHE); r = await cache.match(url); doCache = !!r; } catch {}
  if (!r) { r = await fetch(url); if (!r.ok) throw new Error(`HTTP ${r.status} em ${url}`); }
  const leitor = r.body.getReader(), partes = [];
  let n = 0;
  for (;;) {
    const { done, value } = await leitor.read();
    if (done) break;
    partes.push(value); n += value.length; somar(value.length);
  }
  const buf = new Uint8Array(n); let o = 0;
  for (const p of partes) { buf.set(p, o); o += p.length; }
  if (!doCache) try { cache && await cache.put(url, new Response(buf)); } catch {}
  return buf.buffer;
}

// Uma instância do fonemizador por lote de frases; o .wasm e o .data são baixados/compilados só uma vez.
function fonemizar(frases) {
  return new Promise((resolve, reject) => {
    const saida = [];
    createPiperPhonemize({
      instantiateWasm: (imports, ok) => { WebAssembly.instantiate(wasmFon, imports).then(i => ok(i, wasmFon)); return {}; },
      getPreloadedPackage: () => dadosFon,
      print: linha => { saida.push(JSON.parse(linha).phonemes); if (saida.length === frases.length) resolve(saida); },
      printErr: m => console.warn("[cadu] espeak:", m),
    }).then(m => m.callMain(["-l", cfg.espeak.voice, "--input",
      JSON.stringify(frases.map(text => ({ text }))), "--espeak_data", "/espeak-ng-data"]))
      .catch(reject);
  });
}

function paraIds(fonemas) {
  const mapa = cfg.phoneme_id_map, ids = [...mapa["^"], ...mapa["_"]];
  for (const p of fonemas) if (mapa[p]) ids.push(...mapa[p], ...mapa["_"]);
  ids.push(...mapa["$"]);
  return ids;
}

async function gerar(ids, escala) {
  const out = await sessao.run({
    input: new ort.Tensor("int64", BigInt64Array.from(ids, BigInt), [1, ids.length]),
    input_lengths: new ort.Tensor("int64", BigInt64Array.of(BigInt(ids.length)), [1]),
    scales: new ort.Tensor("float32", Float32Array.of(cfg.inference.noise_scale, escala, cfg.inference.noise_w), [3]),
  });
  return out.output.data;
}

async function iniciar() {
  const t0 = performance.now(), tempos = {};
  const marcar = nome => { tempos[nome] = Math.round(performance.now() - t0 - Object.values(tempos).reduce((s, v) => s + v, 0)); };
  ort.env.wasm.wasmPaths = base + "vendor/ort-cadu/";
  ort.env.wasm.numThreads = self.crossOriginIsolated ? Math.min(4, navigator.hardwareConcurrency || 1) : 1;
  try {
    const cache = await caches.open(CACHE);
    if ((await Promise.all(ARQUIVOS.map(a => cache.match(base + a.caminho)))).every(Boolean)) BAIXAR = 0.15;
  } catch {}
  enviar({ tipo: "progresso", etapa: "baixando", n: 0, total: TOTAL, de: 0, ate: 0, ms: 0 });
  const [c, wasm, dados, ortWasm, onnx] = await Promise.all(ARQUIVOS.map(baixar));
  marcar("arquivos");
  cfg = JSON.parse(new TextDecoder().decode(c));
  dadosFon = dados;
  ort.env.wasm.wasmBinary = ortWasm;
  // o fonemizador compila em paralelo com a sessão do modelo, que é a etapa mais demorada
  etapa("preparando", BAIXAR, 0.93, 900);
  [wasmFon, sessao] = await Promise.all([
    WebAssembly.compile(wasm),
    ort.InferenceSession.create(onnx, { executionProviders: ["wasm"], graphOptimizationLevel: "all" }),
  ]);
  marcar("sessao");
  etapa("aquecendo", 0.93, 1, 250);
  await gerar(paraIds((await fonemizar(["Oi."]))[0]), 1); // aquecimento
  marcar("aquecimento");
  enviar({ tipo: "pronto", segundos: (performance.now() - t0) / 1000, sr: cfg.audio.sample_rate,
    threads: ort.env.wasm.numThreads, tempos });
}

// Resolve quando a frase i estiver a até ADIANTE da que toca, ou quando a fala for cancelada.
const esperarVez = (i, id) => new Promise(ok => {
  acordar = () => { if (id !== atual || i - tocando <= ADIANTE) { acordar = null; ok(); } };
});

// Gera a partir da frase `de` (usado para retomar com outra velocidade no meio da fala).
// A 1ª frase é fonemizada sozinha para o primeiro som sair sem esperar o texto inteiro.
async function falar({ id, frases, de = 0, velocidade }) {
  if (id !== atual) return;
  tocando = de;
  const primeira = fonemizar([frases[de]]);
  const resto = de + 1 < frases.length ? primeira.then(() => fonemizar(frases.slice(de + 1))) : null;
  const escala = cfg.inference.length_scale / (velocidade || 1);
  for (let i = de; i < frases.length; i++) {
    if (i - tocando > ADIANTE) await esperarVez(i, id);
    if (id !== atual) return;
    const fonemas = i === de ? (await primeira)[0] : (await resto)[i - de - 1];
    if (id !== atual) return;
    const t = performance.now();
    const pcm = suavizar(await gerar(paraIds(fonemas), escala), cfg.audio.sample_rate);
    if (id !== atual) return;
    enviar({ tipo: "audio", id, i, pcm, segundos: (performance.now() - t) / 1000 }, [pcm.buffer]);
  }
  enviar({ tipo: "fim", id });
}

let fila = Promise.resolve();
onmessage = ({ data }) => {
  if (data.tipo === "tocando") { if (data.id === atual) { tocando = data.i; acordar?.(); } return; }
  if (data.tipo === "parar") { atual = -1; acordar?.(); return; }
  if (data.tipo === "falar") { atual = data.id; acordar?.(); } // cancela o anterior imediatamente
  const tarefa = data.tipo === "iniciar" ? iniciar : falar;
  fila = fila.then(() => tarefa(data)).catch(e => enviar({ tipo: "erro", id: data.id, mensagem: String(e?.message || e) }));
};
