// Confere que o fonemizador do site é o do treino: fonemiza o dataset CC0 da voz e compara a contagem de
// cada fonema com a que o Piper gravou em cadu.json (phoneme_counts). Tem de dar diferença zero.
// Com --texto "…" só mostra a IPA de um texto, já com os acertos de public/pronuncia.js.
//   curl -LO https://github.com/OHF-Voice/voice-datasets/releases/download/v1.0.0/pt_BR-cadu.zip
//   unzip pt_BR-cadu.zip -d build/dataset && node scripts/conferir_fonemas.mjs build/dataset
import { readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import criarEspeak from "../public/vendor/espeak/espeak.mjs";
import { criarFonemizador } from "../public/fonemas.js";

const soTexto = process.argv[2] === "--texto"; // o dataset é conferido sem os acertos de pronúncia, como no treino
const pub = new URL("../public/", import.meta.url), dir = process.argv[2] ?? "build/dataset";
const cfg = JSON.parse(readFileSync(new URL("models/cadu.json", pub), "utf8"));
const fonemizar = await criarFonemizador(criarEspeak, await WebAssembly.compile(readFileSync(new URL("vendor/espeak/espeak.wasm", pub))), cfg, ...(soTexto ? [] : [t => t]));

if (soTexto) { // só mostra como o espeak lê o texto, sem normalizar
  console.log(fonemizar(process.argv.slice(3).join(" ")).join(""));
  process.exit(0);
}
const textos = readdirSync(dir, { recursive: true }).filter(f => f.endsWith(".txt")).sort();
if (!textos.length) { console.error(`nenhum .txt em ${dir}`); process.exit(1); }
const conta = {};
for (const f of textos)
  for (const p of fonemizar(readFileSync(join(dir, f), "utf8").trim().split(/\s+/).join(" "))) conta[p] = (conta[p] ?? 0) + 1;

const treino = cfg.phoneme_counts, difere = [];
for (const p of new Set([...Object.keys(conta), ...Object.keys(treino)]))
  if ((conta[p] ?? 0) !== (treino[p] ?? 0)) difere.push(`${p}: ${conta[p] ?? 0} aqui, ${treino[p] ?? 0} no treino`);
console.log(`${textos.length} textos, ${Object.values(conta).reduce((a, b) => a + b, 0)} fonemas`);
console.log(difere.length ? "DIFERE DO TREINO\n  " + difere.join("\n  ") : "idêntico ao treino");
process.exit(difere.length ? 1 : 0);
