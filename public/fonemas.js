// Texto → ids de fonemas, igual ao que o Piper fez no treino da voz. Qualquer diferença aqui (versão do
// espeak-ng, acentos sem decompor, ditongos separados) manda à voz símbolos que ela nunca ouviu.
// Compartilhado pelo worker, pelo CLI e pelo dist/cadu.html.

import { pronunciar } from "./pronuncia.js";

/** Cria o fonemizador a partir da cola do espeak (criarEspeak) e do .wasm já compilado. Com `cru`, sai
 *  exatamente o que o Piper usou no treino, sem os acertos de pronuncia.js nem de trocarNaoTreinados. */
export async function criarFonemizador(criarEspeak, wasm, cfg, { cru = false } = {}) {
  const m = await criarEspeak({
    instantiateWasm: (imports, ok) => { WebAssembly.instantiate(wasm, imports).then(i => ok(i, wasm)); return {}; },
    printErr: x => console.warn("[cadu] espeak:", x),
  });
  const r = m.ccall("iniciar", "number", ["string"], [cfg.espeak.voice]);
  if (r !== 0) throw new Error(`espeak-ng não iniciou (${r})`);
  const separar = frase => separarFonemas(m.ccall("fonemizar", "string", ["string"], [frase]), cfg.vowel_clusters);
  return cru ? separar : frase => trocarNaoTreinados(separar(pronunciar(frase)));
}

/** IPA → lista de fonemas: tira as marcas de troca de língua "(en)", decompõe os acentos (o til vira
 *  um fonema à parte) e junta os ditongos que a voz conhece como um símbolo só. */
export function separarFonemas(ipa, ditongos = []) {
  const letras = [...ipa.replace(/\([^)]+\)/g, "").normalize("NFD")], juntos = new Set((ditongos ?? []).map(d => d.join("")));
  const saida = [];
  for (let i = 0; i < letras.length; i++) {
    const par = letras[i] + (letras[i + 1] ?? "");
    if (letras[i + 1] && juntos.has(par)) { saida.push(par); i++; }
    else saida.push(letras[i]);
  }
  return saida;
}

// Símbolos que têm id no modelo, mas que o treino não viu (ou viu até 3 vezes em 84 mil): a voz os fala de
// qualquer jeito. "Isso dói" soava "isso dou", porque nenhuma frase do dataset tem "ói". Cada um vira o som
// treinado mais próximo, como um brasileiro diria. "ɔ"+"i" ficou melhor que "ɔ"+"ɪ" no ASR (41 × 38 de 42).
const NAO_TREINADOS = { "ɔɪ": ["ɔ", "i"], h: ["x"], "ʁ": ["x"], r: ["ɾ"], "ð": ["d"], "θ": ["t"],
  "ə": ["ɐ"], "ʌ": ["ɐ"], "ɜ": ["ɛ"], "ɒ": ["ɔ"] };

export function trocarNaoTreinados(fonemas) {
  return fonemas.flatMap((p, i) => {
    // o r inglês: "trailer" tem o r de "trem"; "rock" e "Harry", o de "rato"
    if (p === "ɹ") return /^[pbtdkɡfv]$/.test(fonemas.slice(0, i).findLast(x => !/^[ˈˌ]$/.test(x)) ?? "") ? ["ɾ"] : ["x"];
    return Object.hasOwn(NAO_TREINADOS, p) ? NAO_TREINADOS[p] : [p];
  });
}

export function paraIds(fonemas, mapa) {
  const ids = [...mapa["^"], ...mapa["_"]];
  for (const p of fonemas) if (mapa[p]) ids.push(...mapa[p], ...mapa["_"]);
  ids.push(...mapa["$"]);
  return ids;
}
