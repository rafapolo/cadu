// Acertos de pronúncia aplicados ao texto que vai para o espeak-ng (a tela mostra o texto original).
// O espeak já lê bem quase tudo, inclusive "o jogo" / "eu jogo"; aqui só entra o que ele erra, reescrito
// de um jeito que ele acerta. Para conferir: node scripts/conferir_fonemas.mjs --texto "…".

// palavra inteira, com acentos (o \b do JavaScript não os conhece)
const palavra = s => new RegExp(`(?<![\\p{L}\\d])(?:${s})(?![\\p{L}\\d])`, "giu");

// Substantivos que têm par no verbo: "o molho" (ô) e "eu molho" (ó). Com artigo o espeak acerta; sem ele, lê o
// verbo ("com mólho", "consérto de celular"). Aqui vale o substantivo quando vem depois destas palavras, antes
// de "de/do/da" ou sozinho; "eu choro de raiva" e "Conserto celulares" continuam verbo.
const NOMES = { molho: "môlho", conserto: "consêrto", concerto: "concêrto", choro: "chôro", troco: "trôco",
  sopro: "sôpro", sufoco: "sufôco", rolo: "rôlo", rodo: "rôdo", toco: "tôco", tropeço: "tropêço", desprezo: "desprêzo",
  apelo: "apêlo", namoro: "namôro", consolo: "consôlo", sossego: "sossêgo", enterro: "entêrro", decoro: "decôro",
  acerto: "acêrto", aperto: "apêrto", controle: "contrôle", piloto: "pilôto", tempero: "tempêro", atropelo: "atropêlo" };
const ANTES = "com|sem|sob|por|em|muito|pouco|tanto|quanto|mais|menos|cada|qual|algum|nenhum|bom|mau|grande|falta|há|houve|tem|ter|teve";
const DO_VERBO = "eu|não|nunca|já|sempre|só|também|ainda|quase|agora|nem|me|te|se|lhe|que|quando|como|onde|enquanto|porque|mas|ele|ela|você";
const nomes = Object.keys(NOMES).join("|");
const SUBSTANTIVOS = [`(?<=(?<!\\p{L})(?:${ANTES}) )(?:${nomes})`, `(?<!(?<!\\p{L})(?:${DO_VERBO}) )(?:${nomes})(?= d[eoa]s? )`,
  `(?<=^)(?:${nomes})(?=[.!?]?$)`].map(palavra);

const TROCAS = [
  ...SUBSTANTIVOS.map(de => [de, p => NOMES[p.toLowerCase()]]),
  // o espeak dá acento fraco a "para", e antes de artigo a voz o atropela (116 a 128 ms em "para a escola"); com
  // o acento forte, 139 a 186 ms. Só ali: "vou pára casa" passa a soar "para a casa"
  [palavra("para(?= (?:[ao]s?|uma?)(?!\\p{L}))"), "pára"],
  // "gu" e "qu" sem o u: o espeak diz "distingüir" e "líqüido"
  [/(?<!\p{L})((?:dist|ext)ing)u(?=[eií])/giu, "$1h"], [/(?<!\p{L})l([ií])quid/giu, "l$1kid"],
  // e estes com o u, que ele engole
  [palavra("(bi|tri|mono|pluri)língue(s?)"), "$1língwe$2"], [palavra("pinguins"), "pingwins"],
  [palavra("esposos"), "espôsos"], [palavra("coros"), "córos"],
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
  [palavra("habitat(s?)"), "ábitat$1"], [palavra("tablet(s?)"), "téblet$1"], [palavra("spoiler(s?)"), "spóiler$1"],
  [palavra("derby"), "dérbi"], [palavra("rugby"), "râgbi"], [palavra("thriller(s?)"), "tríler$1"],
  [palavra("yakisoba"), "yakissoba"], [palavra("sommelier"), "someliê"], [palavra("maison"), "mezón"],
  [palavra("mexico"), "méxico"], [palavra("milk-?shake(s?)"), "milque chêique$1"],
  // a voz engole estes; escritos assim, o ASR passa a ouvir a palavra certa
  [palavra("apt([oa]s?)"), "ápit$1"], [palavra("irmãozinho(s?)"), "irmão zinho$1"],
];

/** Texto da frase como o espeak deve recebê-lo. A voz só sabe terminar uma frase com . ? ! , ; ou : —
 *  sem isso (título, item de lista) ou com reticências, que não existem no treino, ela para no ar. */
export function pronunciar(frase) {
  let t = frase.trim();
  for (const [de, para] of TROCAS) t = t.replace(de, para);
  t = t.replace(/(?:…|\.{2,})+/g, ".");
  return /[.!?,;:]["'”’)\]]*$/.test(t) ? t : t + ".";
}
