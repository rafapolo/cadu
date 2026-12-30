// Texto → ids de fonemas, igual ao que o Piper fez no treino da voz. Qualquer diferença aqui (versão do
// espeak-ng, acentos sem decompor, ditongos separados) manda à voz símbolos que ela nunca ouviu.
// Compartilhado pelo worker, pelo CLI e pelo dist/cadu.html.

import { pronunciar } from "./pronuncia.js";

/** Cria o fonemizador a partir da cola do espeak (criarEspeak) e do .wasm já compilado. `ajustar` reescreve a
 *  frase antes do espeak (pronuncia.js); a conferência com o treino passa a identidade. */
export async function criarFonemizador(criarEspeak, wasm, cfg, ajustar = pronunciar) {
  const m = await criarEspeak({
    instantiateWasm: (imports, ok) => { WebAssembly.instantiate(wasm, imports).then(i => ok(i, wasm)); return {}; },
    printErr: x => console.warn("[cadu] espeak:", x),
  });
  const r = m.ccall("iniciar", "number", ["string"], [cfg.espeak.voice]);
  if (r !== 0) throw new Error(`espeak-ng não iniciou (${r})`);
  return frase => separarFonemas(m.ccall("fonemizar", "string", ["string"], [ajustar(frase)]), cfg.vowel_clusters);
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

export function paraIds(fonemas, mapa) {
  const ids = [...mapa["^"], ...mapa["_"]];
  for (const p of fonemas) if (mapa[p]) ids.push(...mapa[p], ...mapa["_"]);
  ids.push(...mapa["$"]);
  return ids;
}
