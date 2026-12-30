// Acertos de pronúncia aplicados ao texto que vai para o espeak-ng (a tela mostra o texto original).
// O espeak já lê bem quase tudo, inclusive "o jogo" / "eu jogo"; aqui só entra o que ele erra, reescrito
// de um jeito que ele acerta. Para conferir: node scripts/conferir_fonemas.mjs --texto "…".

// palavra inteira, com acentos (o \b do JavaScript não os conhece)
const palavra = s => new RegExp(`(?<![\\p{L}\\d])(?:${s})(?![\\p{L}\\d])`, "giu");

const TROCAS = [
  // "sede" (matriz) é aberto; "sede" (de água) é fechado, e é como o espeak lê sempre
  [palavra("(?<!(?<!\\p{L})(?:de|com|sem|muita|tanta|a) )sede(?= (?:d[ao]s?|em|n[ao]s?|social|própria|administrativa|central|nacional|regional|principal|fica)(?!\\p{L}))"), "séde"],
  [palavra("(?<=(?<!\\p{L})(?:a|à) )sede(?= (?:d[ao]s?|em|n[ao]s?|social|própria|administrativa|central|nacional|regional|principal|fica)(?!\\p{L}))"), "séde"],
  [palavra("(?<=(?<!\\p{L})(?:na|nova|antiga|atual|cuja|futura) )sede"), "séde"],
  // o substantivo; "não meta", "se meta" são do verbo meter
  [palavra("(?<!(?<!\\p{L})(?:não|nunca|se|me|te|lhe) )meta"), "méta"],
  // o talher; "vou colher" e "colher flores" são o verbo
  [palavra("colher(?= de (?:chá|sopa|sobremesa|café|pau|servir))"), "colhér"],
  [palavra("colheres"), "colhéres"],
  [palavra("forma(?= de (?:bolo|pudim|gelo|pizza|pão|empada)(?!\\p{L}))"), "fôrma"],
  [palavra("olho(?= d['’]água)"), "ôlho"], [palavra("riachuelo"), "riachuélo"],
  [palavra("ipea"), "ipéa"], [palavra("uerj"), "uérji"],
  [palavra("chloé"), "cloé"], [palavra("margot"), "margô"],
  // digitado sem acento
  [palavra("voce(s?)"), "você$1"], [palavra("nao"), "não"],
  // marcas e termos em inglês
  [palavra("iphone(s?)"), "aifône$1"], [palavra("ipad(s?)"), "aipéd$1"], [palavra("ifood"), "aifúdi"],
  [palavra("smartphone(s?)"), "smartfône$1"], [palavra("linkedin"), "linquedín"], [palavra("bluetooth"), "blutúfi"],
  [palavra("uber eats"), "uber íts"], [palavra("team"), "tim"],
];

/** Texto da frase como o espeak deve recebê-lo. A voz só sabe terminar uma frase com . ? ! , ; ou : —
 *  sem isso (título, item de lista) ou com reticências, que não existem no treino, ela para no ar. */
export function pronunciar(frase) {
  let t = frase.trim();
  for (const [de, para] of TROCAS) t = t.replace(de, para);
  t = t.replace(/(?:…|\.{2,})+/g, ".");
  return /[.!?,;:]["'”’)\]]*$/.test(t) ? t : t + ".";
}
