// Texto → ids de fonemas, igual ao que o Piper fez no treino da voz. Qualquer diferença aqui (versão do
// espeak-ng, acentos sem decompor, ditongos separados) manda à voz símbolos que ela nunca ouviu.
// Compartilhado pelo worker, pelo CLI e pelo dist/cadu.html.

import { pronunciar, trocasDe } from "./pronuncia.js";

/** Cria o fonemizador a partir da cola do espeak (criarEspeak) e do .wasm já compilado. Com `cru`, sai
 *  exatamente o que o Piper usou no treino, sem os acertos de pronuncia.js nem de trocarSons. `pronuncia`
 *  é o dicionário do projeto, { palavra: como se lê }. */
export async function criarFonemizador(criarEspeak, wasm, cfg, { cru = false, pronuncia } = {}) {
  const m = await criarEspeak({
    instantiateWasm: (imports, ok) => { WebAssembly.instantiate(wasm, imports).then(i => ok(i, wasm)); return {}; },
    printErr: x => console.warn("[cadu] espeak:", x),
  });
  const r = m.ccall("iniciar", "number", ["string"], [cfg.espeak.voice]);
  if (r !== 0) throw new Error(`espeak-ng não iniciou (${r})`);
  const separar = frase => separarFonemas(m.ccall("fonemizar", "string", ["string"], [frase]), cfg.vowel_clusters);
  const extras = trocasDe(pronuncia);
  return cru ? separar : frase => trocarSons(separar(pronunciar(frase, extras)));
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
// O "aɪ" existe no treino (221 vezes), mas some em muitas palavras ("Taipas" soava "tapas"): separado, o ASR
// acerta 51 de 66, contra 30. Com "eɪ", "aʊ" e "ŋ" separar não ajudou.
const SONS = { "ɔɪ": ["ɔ", "i"], "aɪ": ["a", "ɪ"], h: ["x"], "ʁ": ["x"], r: ["ɾ"], "ð": ["d"], "θ": ["t"],
  "ə": ["ɐ"], "ʌ": ["ɐ"], "ɜ": ["ɛ"], "ɒ": ["ɔ"] };

// O r de fim de sílaba ("porta", "falar") é o de "rato", como no Rio. Antes de vogal, mesmo na palavra seguinte
// ("caro", "falar alto"), continua o r leve. Dentro da palavra vai dobrado: com um só a voz o engole ("cargo" soava
// "cago"), e antes de pausa ("por favor.") fica o leve, que ali soa mais natural. Em 150 palavras soltas o ASR acerta 138 com ele dobrado, 105 com um só e 125 com o r leve.
const VOGAL = /^[aeiouɐɛɔɪʊəjwʲ]/;
const fimDeSilaba = (fonemas, i) => !VOGAL.test(fonemas.slice(i + 1).find(x => !/^[ˈˌ ]$/.test(x)) ?? "");

export function trocarSons(fonemas) {
  return fonemas.flatMap((p, i) => {
    if (p === "ɾ" && fimDeSilaba(fonemas, i)) {
      const depois = fonemas.slice(i + 1, i + 3).join("");
      if (/^[ˈˌ]?\p{L}/u.test(depois)) return ["x", "x"];
      return /^ /.test(depois) ? ["x"] : ["ɾ"];
    }
    // o l de "flora", "placar", "clima" some com um só ("fora", "pacar"). Com um espaço antes ele sai claro e curto, como no
    // Rio, sem pausa; dobrado o ASR também entende, mas soa a Portugal, assim como o l escuro (ɫ)
    if (p === "l" && /^[pbtdkɡfvsz]$/.test(fonemas[i - 1] ?? "")) return [" ", "l"];
    // o r de "pedra", "quadro", "Acre", logo depois da sílaba forte, também some ("peda", "aqui"): 30 de 33 dobrado, contra 25.
    // Antes dela ("ladrão") dobrar atrapalha
    if (p === "ɾ" && /^[dk]$/.test(fonemas[i - 1] ?? "") && fonemas[i - 3] === "ˈ") return ["ɾ", "ɾ"];
    // "faltou" soava "fotou" (3 de 10); com o ditongo separado, 10 de 10. Nos outros "au" separar não ajuda
    if (p === "aʊ" && fonemas[i + 1] === "t" && /^f$/.test(fonemas.slice(0, i).findLast(x => !/^[ˈˌ]$/.test(x)) ?? "")) return ["a", "w"];
    // "quinhentos" soava "bem" ou "duzentos" (2 de 15): dito "quinientos", 15 de 15. Aqui, e não em pronuncia.js, porque
    // "500" quem escreve por extenso é o espeak
    if (p === "ɲ" && fonemas.slice(0, i).filter(x => !/^[ˈˌ]$/.test(x)).slice(-2).join("") === "ki" && fonemas.slice(i + 1, i + 6).join("") === "ˈe\u0303nt") return ["n", "i", "ʲ"];
    // o r inglês: "trailer" tem o r de "trem"; "rock" e "Harry", o de "rato"
    if (p === "ɹ") return /^[pbtdkɡfv]$/.test(fonemas.slice(0, i).findLast(x => !/^[ˈˌ]$/.test(x)) ?? "") ? ["ɾ"] : ["x"];
    // no fim da frase a voz alonga o último som, e "dói." virava "do-ei": ali o i é semivogal, mais curto
    if (p === "ɔɪ" && !fonemas.slice(i + 1).some(x => /\p{L}/u.test(x))) return ["ɔ", "j"];
    return Object.hasOwn(SONS, p) ? SONS[p] : [p];
  });
}

export function paraIds(fonemas, mapa) {
  const ids = [...mapa["^"], ...mapa["_"]];
  for (const p of fonemas) if (mapa[p]) ids.push(...mapa[p], ...mapa["_"]);
  ids.push(...mapa["$"]);
  return ids;
}
