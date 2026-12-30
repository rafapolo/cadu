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

// Nomes ingleses comuns aqui que o espeak lê com o acento ou as letras trocadas ("destér", "noá", "jê-jean")
const ESTRANGEIROS = { aaron: "éron", barney: "bárnei", baxter: "báxter", caleb: "cáleb", calvin: "cálvin", courtney: "córtnei",
  derek: "dérek", dexter: "déxter", dixon: "díkson", erik: "érik", ethan: "íten", evan: "évan", fisher: "fícher", garrett: "gárret",
  george: "djórdj", gibbs: "guíbs", harold: "rárold", hayley: "rêilei", hogan: "rôgan", hudson: "rúdson", jacob: "djêicob", janet: "djânet",
  jean: "djin", jeffrey: "djéfri", judith: "djúdith", katie: "quêiti", kenneth: "quéneth", killer: "quíler",
  logan: "lôgan", marvin: "márvin", megan: "mégan", mickey: "míqui", mikey: "máiqui", nathan: "nêitan", noah: "nôa",
  oscar: "óscar", peggy: "pégui", phoebe: "fíbi", riley: "ráilei", shannon: "chénon", sheldon: "chéldon", sherlock: "chérlock",
  sophie: "sófi", stripper: "estríper" };

// Abreviações de conversa, só em minúsculas: "TB" é terabyte e "MT" é Mato Grosso
const CONVERSA = { vc: "você", vcs: "vocês", tb: "também", tbm: "também", pq: "porque", blz: "beleza", obg: "obrigado", hj: "hoje",
  qdo: "quando", vdd: "verdade", msg: "mensagem", msgs: "mensagens", mto: "muito", mt: "muito", td: "tudo", dps: "depois", cmg: "comigo", ctg: "contigo" };
const tabela = (t, f) => new RegExp(palavra(Object.keys(t).join("|")).source, f);

const TROCAS = [
  [tabela(CONVERSA, "gu"), p => CONVERSA[p]],
  [palavra("k{3,}"), "rá rá rá"], [new RegExp(palavra("(?:rs)+").source, "gu"), "risos"],
  [palavra("hm+|m{3,}"), "hum"], [palavra("sh{2,}"), "xiu"],
  [tabela(ESTRANGEIROS, "giu"), p => ESTRANGEIROS[p.toLowerCase()]],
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
  // "seca" adjetivo ou substantivo (ê); "ele seca o cabelo" é o verbo
  [palavra(`(?<!(?<!\\p{L})(?:${DO_VERBO}) )seca(?! (?:[ao]s?|ao|rápido|logo)(?!\\p{L}))`), "sêca"],
  [palavra("(?<=(?<!\\p{L})(?:o|um|do|no|com) )fecho"), "fêcho"],
  // digitado sem acento
  [palavra("alguem"), "alguém"], [palavra("ninguem"), "ninguém"], [palavra("tambem"), "também"], [palavra("numero(s?)"), "número$1"],
  [palavra("voce(s?)"), "você$1"], [palavra("nao"), "não"],
  // marcas e termos em inglês
  [palavra("iphone(s?)"), "aifône$1"], [palavra("ipad(s?)"), "aipéd$1"], [palavra("ifood"), "aifúdi"],
  [palavra("smartphone(s?)"), "smartfône$1"], [palavra("linkedin"), "linquedín"], [palavra("bluetooth"), "blutúfi"],
  [palavra("uber eats"), "uber íts"], [palavra("team"), "tim"],
  [palavra("habitat(s?)"), "ábitat$1"], [palavra("tablet(s?)"), "téblet$1"], [palavra("spoiler(s?)"), "spóiler$1"],
  [palavra("derby"), "dérbi"], [palavra("rugby"), "râgbi"], [palavra("thriller(s?)"), "tríler$1"],
  [palavra("yakisoba"), "yakissoba"], [palavra("sommelier"), "someliê"], [palavra("maison"), "mezón"],
  [palavra("mexico"), "méxico"], [palavra("hóquei"), "róquei"], [palavra("milk-?shake(s?)"), "milque chêique$1"],
  // a voz engole estes; escritos assim, o ASR passa a ouvir a palavra certa
  [palavra("apt([oa]s?)"), "ápit$1"], [palavra("irmãozinho(s?)"), "irmão zinho$1"],
];

/** Dicionário do projeto, { "palavra": "como se lê" }, no formato de TROCAS. Vale antes das regras daqui; as
 *  expressões mais longas primeiro, para "São João del Rei" ganhar de "João". */
export function trocasDe(dicionario = {}) {
  return Object.entries(dicionario).sort(([a], [b]) => b.length - a.length)
    .map(([de, para]) => [palavra(de.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")), () => para]);
}

/** Texto da frase como o espeak deve recebê-lo. A voz só sabe terminar uma frase com . ? ! , ; ou : —
 *  sem isso (título, item de lista) ou com reticências, que não existem no treino, ela para no ar. */
export function pronunciar(frase, extras = []) {
  let t = frase.trim();
  for (const [de, para] of [...extras, ...TROCAS]) t = t.replace(de, para);
  t = t.replace(/(?:…|\.{2,})+/g, ".");
  return /[.!?,;:]["'”’)\]]*$/.test(t) ? t : t + ".";
}
