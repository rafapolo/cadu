// Normalização de texto pt-BR para o Piper/espeak-ng + divisão em frases.
// Funções puras, sem dependências: rodam no navegador e no Node (testes).
//
// Só reescreve o que o espeak-ng lê errado. Números, romanos, ordinais e a maioria das siglas (IBGE, STF,
// CPF, ONU…) já saem certos do espeak; para ver como ele lê algo: scripts/conferir_fonemas.mjs --texto "…".

// ---------- abreviações ----------
const ABREVIACOES = {
  "Sr.": "senhor", "Sra.": "senhora", "Srta.": "senhorita", "Srs.": "senhores", "Sras.": "senhoras",
  "Dr.": "doutor", "Dra.": "doutora", "Drs.": "doutores", "Prof.": "professor", "Profa.": "professora",
  "Profª.": "professora", "Eng.": "engenheiro", "Exmo.": "excelentíssimo", "Exma.": "excelentíssima",
  "Ilmo.": "ilustríssimo", "Ilma.": "ilustríssima", "V.Exa.": "vossa excelência", "V. Exa.": "vossa excelência",
  "Av.": "avenida", "Rod.": "rodovia", "Pça.": "praça", "Jd.": "jardim", "Apto.": "apartamento", "Apt.": "apartamento",
  "Ltda.": "limitada", "Cia.": "companhia", "S.A.": "S A", "Jr.": "júnior", "etc.": "etcétera",
  "p.ex.": "por exemplo", "p. ex.": "por exemplo", "ex.:": "exemplo:", "obs.:": "observação:", "obs.": "observação",
  "pág.": "página", "págs.": "páginas", "tel.": "telefone", "aprox.": "aproximadamente", "séc.": "século",
  "mín.": "mínima", "máx.": "máxima", "a.C.": "antes de Cristo", "d.C.": "depois de Cristo", "Depto.": "departamento", "Sto.": "santo", "Sta.": "santa",
};
// Só valem antes de número ou romano ("art. 5", "cap. IV"), porque soltas são outra coisa.
const ABREV_NUMERO = { art: "artigo", arts: "artigos", cap: "capítulo", vol: "volume", p: "página", pp: "páginas",
  fl: "folha", fls: "folhas", fig: "figura", inc: "inciso", ed: "edição", km: "quilômetro" };
// Só valem antes de nome próprio ("Gen. Osório", "Gov. Tarso").
const ABREV_NOME = { Gov: "governador", Dep: "deputado", Sen: "senador", Pres: "presidente", Min: "ministro",
  Gen: "general", Cel: "coronel", Cap: "capitão", Sgt: "sargento", Ten: "tenente", Pe: "padre", S: "São" };
const MESES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto",
  "setembro", "outubro", "novembro", "dezembro"];

// ---------- unidades e moedas ----------
const UNIDADES = {
  "km/h": ["quilômetro por hora", "quilômetros por hora"], "m/s": ["metro por segundo", "metros por segundo"],
  "km²": ["quilômetro quadrado", "quilômetros quadrados"], "m²": ["metro quadrado", "metros quadrados"],
  "cm²": ["centímetro quadrado", "centímetros quadrados"], "m³": ["metro cúbico", "metros cúbicos"],
  "cm³": ["centímetro cúbico", "centímetros cúbicos"], km: ["quilômetro", "quilômetros"], m: ["metro", "metros"],
  cm: ["centímetro", "centímetros"], mm: ["milímetro", "milímetros"], ha: ["hectare", "hectares"],
  kg: ["quilo", "quilos"], g: ["grama", "gramas"], mg: ["miligrama", "miligramas"],
  l: ["litro", "litros"], L: ["litro", "litros"], ml: ["mililitro", "mililitros"], mL: ["mililitro", "mililitros"],
  min: ["minuto", "minutos"], kWh: ["quilovátiora", "quilovátioras"], kW: ["quilovátio", "quilovátios"],
  MW: ["megavátio", "megavátios"], Hz: ["rértis", "rértis"], MHz: ["megarrértis", "megarrértis"], GHz: ["gigarrértis", "gigarrértis"],
  KB: ["quilobaite", "quilobaites"], MB: ["megabaite", "megabaites"], GB: ["gigabaite", "gigabaites"], TB: ["terabaite", "terabaites"],
  "°C": ["grau Celsius", "graus Celsius"],
  "°F": ["grau Fahrenheit", "graus Fahrenheit"], "°": ["grau", "graus"],
};
const POR_UNIDADE = { kg: "quilo", g: "grama", l: "litro", L: "litro", m: "metro", "m²": "metro quadrado", km: "quilômetro",
  h: "hora", hora: "hora", dia: "dia", mês: "mês", ano: "ano", semana: "semana", pessoa: "pessoa", unidade: "unidade" };
const MOEDAS = { "R$": ["real", "reais"], "US$": ["dólar", "dólares"], "U$": ["dólar", "dólares"],
  "$": ["dólar", "dólares"], "€": ["euro", "euros"], "£": ["libra", "libras"] };

// ---------- gênero ----------
// O espeak lê todo número no masculino ("dois maçãs"). Estas são as pistas de substantivo feminino.
const FEM_LISTA = /^(mulher|vez|mãe|mão|irmã|manhã|maçã|noite|tarde|voz|luz|flor|cor|lei|fase|classe|parte|frase|chave|rede|série|espécie|base|equipe|colher|nuvem|ordem|árvore|carne|ponte|fonte|noz|cruz|pele|sede|torre|nave|crise|greve|morte|metade|gente|avó|fã|análise|hipótese|dose|síndrome|superfície|imagem|viagem|vantagem|mensagem|reportagem|passagem|página)(e?s)?$/;
const MASC_EM_A = /^(dia|mapa|problema|sistema|programa|tema|poema|esquema|cinema|clima|idioma|diploma|drama|grama|quilograma|miligrama|telegrama|planeta|poeta|cometa|pijama|fantasma|trauma|sintoma|teorema|dilema|aroma|carisma|motorista|colega|guarda|papa|quilovátiora|atleta|parágrafo)s?$|istas?$|emas?$/;
const NAO_NOME = /^(a|as|da|das|na|nas|à|às|pela|pelas|para|mas|já|ela|elas|nada|ainda|agora|apenas|era|foi|uma|umas|duas|essa|essas|esta|estas|aquela|aquelas|cada|toda|todas|numa|numas|há|está|será|são|estão|fora|contra|durante)$/;
// Com 1, "-a" sozinho engana ("o grupo 1 ganha"): só vale para o que costuma ser contado.
const CONTAVEIS_EM_A = /^(hora|pessoa|semana|casa|vaga|xícara|pitada|lata|garrafa|caixa|tonelada|libra|fatia|folha|dúzia|década|pergunta|resposta|palavra|letra|linha|página|aula|prova|empresa|escola|loja|cidade|menina|moça|criança|vítima|maçã|laranja|banana|mesa|cadeira|cama|porta|janela|música|foto|etapa|regra|vitória|derrota|rodada|volta|polegada|milha|arroba|légua|gota|dica|ideia|obra|rua|quadra|cópia|fila|peça|bola|taça|colherada)$/;
// Depois de inicial, estas começam outra frase ("Vitamina C. Ela ajuda"), não são sobrenome.
const COMECA_FRASE = "(?:Ela|Ele|Elas|Eles|Os|As|Um|Uma|Não|Sim|Mas|Em|No|Na|Nos|Nas|Para|Por|Isso|Isto|Esse|Essa|Este|Esta|Eu|Você|Vocês|Nós|De|Do|Da|Com|Se|Quando|Como|Que|Já|Depois|Então|Também|Agora|Hoje|Foi|É|Parabéns|Segundo|Ao|Só|Há|Até|Cada|Todos|Todas|Assim|Porém|Seu|Sua|Meu|Minha)";
const NEUTRAS = /^(grandes|principais|maiores|menores|melhores|piores|mil|importantes|diferentes|simples|jovens)$/;

function feminina(palavra, plural) {
  const p = palavra.toLowerCase();
  if (!p || NAO_NOME.test(p) || MASC_EM_A.test(p)) return false;
  if (plural !== /s$/.test(p)) return false;
  if (!plural && /a$/.test(p)) return CONTAVEIS_EM_A.test(p);
  return FEM_LISTA.test(p) || /(a|as|ção|ções|são|sões|dade|dades|gem|gens|tude|tudes)$/.test(p);
}

const UNID = ["", "um", "dois", "três", "quatro", "cinco", "seis", "sete", "oito", "nove", "dez", "onze", "doze", "treze",
  "quatorze", "quinze", "dezesseis", "dezessete", "dezoito", "dezenove"];
const DEZENAS = ["", "", "vinte", "trinta", "quarenta", "cinquenta", "sessenta", "setenta", "oitenta", "noventa"];
const CENTENAS = ["", "cento", "duzentos", "trezentos", "quatrocentos", "quinhentos", "seiscentos", "setecentos", "oitocentos", "novecentos"];

/** Número inteiro por extenso, no feminino, até 999.999 ("duas mil e duzentas"). */
export function extensoFeminino(n) {
  const ate999 = x => {
    if (x === 100) return "cem";
    const partes = [], c = Math.floor(x / 100), r = x % 100;
    if (c) partes.push(CENTENAS[c].replace(/entos$/, "entas"));
    if (r < 20) { if (r) partes.push(UNID[r]); }
    else { partes.push(DEZENAS[Math.floor(r / 10)]); if (r % 10) partes.push(UNID[r % 10]); }
    return partes.join(" e ").replace(/\bum$/, "uma").replace(/\bdois$/, "duas");
  };
  if (n === 0) return "zero";
  const mil = Math.floor(n / 1000), r = n % 1000;
  if (!mil) return ate999(r);
  const m = mil === 1 ? "mil" : `${ate999(mil)} mil`;
  return !r ? m : m + (r <= 100 || r % 100 === 0 ? " e " : " ") + ate999(r);
}

/** "mil e duzentas" se o número concorda com um substantivo feminino a seguir; senão, null (o espeak lê). */
function noGenero(n, p1 = "", p2 = "") {
  const v = +n, nome = NEUTRAS.test(p1) && p2 ? p2 : p1, r = v % 1000, muda = x => /^[12]$/.test(x % 10) && ![11, 12].includes(x % 100) || x % 1000 >= 200;
  if (n[0] === "0" || v > 999999 || !(muda(r) || (v >= 2000 && muda(Math.floor(v / 1000))))) return null;
  return feminina(nome, v !== 1) ? extensoFeminino(v) : null;
}

// ---------- normalização ----------
const esc = s => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const ehUm = n => /^0*1$/.test(n);
const digitos = s => s.replace(/\D/g, "").split("").join(" ");
const maisLonga = o => Object.keys(o).sort((a, b) => b.length - a.length).map(esc).join("|");
// \b do JavaScript não conhece acentos ("5 lâmpadas" casava com "5 l"): fim de palavra de verdade.
const FIM = "(?![\\p{L}\\d²³])", INICIO = "(?<![\\p{L}\\d.,/])";

const RE_ABREV = new RegExp(`(^|[\\s(])(${maisLonga(ABREVIACOES)})(?=([\\s,;:!?)]|$))`, "giu");
const ABREV_MINUSCULAS = Object.fromEntries(Object.entries(ABREVIACOES).map(([a, e]) => [a.toLowerCase(), e]));
const RE_MOEDA = new RegExp(`(?<![\\p{L}$])(${maisLonga(MOEDAS)})\\s?(\\d+)(?:,(\\d+))?(?:\\s?(mil|mi|bi|tri|milhão|milhões|bilhão|bilhões|trilhão|trilhões)${FIM})?(\\s+de\\s+reais)?`, "gu");
const RE_UNIDADE = new RegExp(`(?<![\\p{L}\\d])(\\d+(?:,\\d+)?)\\s?(${maisLonga(UNIDADES)})${FIM}`, "gu");
const RE_INICIAIS = new RegExp(`((?:^|[\\s(])(?:\\p{Lu}\\p{L}+ (?:d[aeo]s? )?)?)((?:\\p{Lu}\\. ?)+)(?!${COMECA_FRASE} )(?=\\p{Lu}\\p{Ll})`, "gu");
const ESCALAS = { mi: ["milhão", "milhões"], bi: ["bilhão", "bilhões"], tri: ["trilhão", "trilhões"] };

export function normalizar(texto) {
  // quebras de linha ficam: são fim de frase para dividirFrases
  let t = " " + texto.replace(/[^\S\n]+/g, " ").replace(/ ?\n\s*/g, "\n").trim() + " ";
  t = t.replace(/(^|\n)\s*[-–—•*]\s+/g, "$1"); // marcador de lista ou travessão de diálogo
  t = t.replace(/[«»“”"]/g, "").replace(/(\d)\s?[º°]\s?(?=[CF](?![\p{L}\d]))/gu, "$1 °");

  // documentos e telefones, antes de qualquer regra de número: dígito a dígito, em grupos
  t = t.replace(/(?<!\d)(\d{3})\.(\d{3})\.(\d{3})-(\d{2})(?!\d)/g, (_, ...g) => g.slice(0, 4).map(digitos).join(", "));
  t = t.replace(/(?<!\d)(\d{2})\.(\d{3})\.(\d{3})\/(\d{4})-(\d{2})(?!\d)/g, (_, ...g) => g.slice(0, 5).map(digitos).join(", "));
  t = t.replace(/(?<!\d)(0[38]00)[ -]?(\d{3})[ -]?(\d{4})(?!\d)/g, (_, ...g) => g.slice(0, 3).map(digitos).join(", "));
  t = t.replace(/(?<!\d)(\d{5})-(\d{3})(?!\d)/g, (_, a, b) => `${digitos(a)}, ${digitos(b)}`); // CEP
  t = t.replace(/(?<![\d+])(?:\+55\s?)?(?:\((\d{2})\)\s?|(\d{2})\s)?(9?\d{4})-(\d{4})(?!\d)/g, (m, d1, d2, a, b) => {
    const ddd = d1 ?? d2;
    if (!ddd && a.length === 4 && +a >= 1000 && +b > +a && +b <= 2100) return m; // 2010-2015: intervalo de anos
    return `${ddd ? ddd + ", " : ""}${digitos(a)}, ${digitos(b)}`;
  });

  // abreviações (o ponto delas não pode quebrar a frase, a não ser que a frase acabe ali)
  t = t.replace(RE_ABREV, (m, antes, ab, depois, pos, tudo) => {
    const resto = tudo.slice(pos + m.length), ext = ABREV_MINUSCULAS[ab.toLowerCase()];
    const fecha = /\.$/.test(ab) && (/^\s*$/.test(resto) || resto[0] === "\n"
      || (/^(etc|ltda|jr|s\.a)\.$/i.test(ab) && /^\s\p{Lu}/u.test(resto)));
    const ext2 = /^\p{Lu}\p{L}*\.:$/u.test(ab) ? ext[0].toUpperCase() + ext.slice(1) : ext;
    return antes + ext2 + (fecha ? "." : "");
  });
  t = t.replace(/(^|[\s(])D\. (?=(\p{Lu}\p{L}+))/gu, (_, a, nome) => `${a}${/a$/.test(nome) ? "dona" : "dom"} `);
  t = t.replace(/(^|[\s(])(\p{L}+)\. ?(?=(\d|[IVXLC]+(?!\p{L})))/gu, (m, a, ab) =>
    Object.hasOwn(ABREV_NUMERO, ab.toLowerCase()) ? `${a}${ABREV_NUMERO[ab.toLowerCase()]} ` : m);
  t = t.replace(/(^|[\s(])(\p{Lu}\p{Ll}*)\. (?=\p{Lu}\p{Ll})/gu, (m, a, ab) => Object.hasOwn(ABREV_NOME, ab) ? `${a}${ABREV_NOME[ab]} ` : m);
  t = t.replace(/(^|[\s(])(jan|fev|mar|abr|mai|jun|jul|ago|set|out|nov|dez)\.?(?: (?=de \d)|\/(?=\d{2}))/giu, (m, a, mes) => {
    const nome = MESES.find(x => x.startsWith(mes.toLowerCase()));
    return m.endsWith("/") ? `${a}${nome} de ` : `${a}${/^\p{Lu}/u.test(mes) ? nome[0].toUpperCase() + nome.slice(1) : nome} `;
  });
  t = t.replace(/(?<!\p{L})n(?:[º°.]|\.º)\s*(?=\d)/giu, "número ");
  t = t.replace(/(?<!\p{L})(na |à |da |pela )R\. (?=\p{Lu}|d[aeo]s? )|(?<![\p{L}.] ?)R\. (?=d[aeo]s? \p{Lu})/gu, "$1rua ");
  // iniciais de nome: "J. R. Silva", "José R. Silva" → sem ponto, para não virar fim de frase
  t = t.replace(RE_INICIAIS, (m, a, ini) =>
    a.trim() || /^(?:\p{Lu}\. ?){2,}$/u.test(ini) ? a + ini.replace(/\. ?/g, " ") : m);

  // datas: 25/12/2026 ou 25.12.2026 → 25 de dezembro de 2026; "dia 1/5" → dia primeiro de maio.
  // d/m sem ano só vira data depois de "dia"/"em"/"até"/"desde" (senão "1/2 xícara" virava data).
  const data = (m, d, mes, a) => {
    if (+mes < 1 || +mes > 12 || +d < 1 || +d > 31) return m;
    return `${+d === 1 ? "primeiro" : +d} de ${MESES[+mes - 1]}${a ? ` de ${a.length === 2 ? (+a > 40 ? "19" : "20") + a : a}` : ""}`;
  };
  t = t.replace(/(?<![\d/])(\d{1,2})\/(\d{1,2})\/(\d{4}|\d{2})(?![\d/])/g, data);
  t = t.replace(/(?<![\d.])(\d{1,2})\.(\d{1,2})\.(\d{4})(?![\d.]\d)/g, data);
  t = t.replace(/(?<![\d-])(\d{4})-(\d{2})-(\d{2})(?![\d-])/g, (m, a, mes, d) => data(m, d, mes, a)); // ISO
  t = t.replace(/(?<![\d/.,])(0?[1-9]|1[0-2])\/((?:19|20)\d{2})(?![\d/])/g, (_, mes, a) => `${MESES[+mes - 1]} de ${a}`);
  const DM = "(\\d{1,2})\\/(\\d{1,2})(?![\\d/])";
  t = t.replace(new RegExp(`(?<!\\p{L})(de) ${DM} (a|até) ${DM}`, "giu"), (m, p, d, mes, a, d2, mes2) =>
    `${p} ${data(`${d}/${mes}`, d, mes)} ${a} ${data(`${d2}/${mes2}`, d2, mes2)}`);
  t = t.replace(new RegExp(`(?<!\\p{L})(dias?|em|até|desde) ${DM}`, "giu"), (m, p, d, mes) => `${p} ${data(`${d}/${mes}`, d, mes)}`);
  for (let antes; antes !== t;) { // "em 15/3, 18/3 e 20/4": a lista continua a data
    antes = t;
    t = t.replace(new RegExp(`( de (?:${MESES.join("|")}))( e | a | ou | até |, )${DM}`, "g"), (m, x, sep, d, mes) => {
      const r = data(null, d, mes); return r ? x + sep + r : m; });
  }

  // horas: 14h, 14h30, 14:30, 14:30:15 → 14 horas, 30 minutos e 15 segundos
  const horas = h => `${+h} ${+h === 1 ? "hora" : "horas"}`;
  t = t.replace(/(?<!\d)(\d{1,2}(?:h\d{0,2}|:\d{2}))\s?[-–]\s?(?=\d{1,2}[h:])/g, "$1 às ");
  t = t.replace(/(?<![\d:,.])(\d{1,2}):(\d{2}):(\d{2})(?![\d:])/g, (m, h, mi, s) => +h > 23 || +mi > 59 || +s > 59 ? m
    : `${horas(h)}, ${+mi} ${+mi === 1 ? "minuto" : "minutos"} e ${+s} ${+s === 1 ? "segundo" : "segundos"}`);
  t = t.replace(/(?<![\d:,.])(\d{1,2})(?:h|:)(\d{2})(?:min)?(?![\p{L}\d:])/gu, (m, h, mi) =>
    +h > 23 || +mi > 59 ? m : horas(h) + (+mi ? ` e ${+mi}` : ""));
  t = t.replace(new RegExp(`(?<![\\d:,.])(\\d{1,2})\\s?hs?${FIM}`, "gu"), (m, h) => +h > 23 ? m : horas(h));

  // separador de milhar: 1.500 → 1500 (não mexe em 3.5 nem em 2.0.1)
  // O ponto também diz que 2.000 é quantidade, e não ano: o gênero é resolvido aqui.
  t = t.replace(/(?<![\d.])(\d{1,3}(?:\.\d{3})+)(?!\d|\.\d)(?= (\p{L}+)(?: (\p{L}+))?|)/gu, (m, n, p1, p2, pos, tudo) => {
    n = n.replace(/\./g, "");
    return /[$€£]\s?$/.test(tudo.slice(Math.max(0, pos - 2), pos)) ? n : noGenero(n, p1, p2) ?? n;
  });

  // dinheiro: R$ 3,50 → 3 reais e 50 centavos; R$ 2,5 milhões → 2,5 milhões de reais
  t = t.replace(RE_MOEDA, (m, simb, n, dec, escala) => {
    const [um, varios] = MOEDAS[simb];
    if (escala) {
      const singular = ehUm(n); // 1 milhão, 1,2 milhão
      const nome = ESCALAS[escala]?.[singular ? 0 : 1] ?? escala;
      return `${n}${dec ? "," + dec : ""} ${nome}${nome === "mil" ? "" : " de"} ${varios}`;
    }
    const inteiro = `${n}${+n >= 1e6 && +n % 1e6 === 0 ? " de" : ""} ${ehUm(n) ? um : varios}`;
    if (!dec || /^0+$/.test(dec)) return inteiro;
    if (dec.length > 2) return `${n},${dec} ${varios}`;
    const c = +dec.padEnd(2, "0"), cents = `${c} ${c === 1 ? "centavo" : "centavos"}`;
    return +n === 0 ? cents : `${inteiro} e ${cents}`;
  });

  // intervalos e placares: 10-20 → 10 a 20; "venceu por 2x1" → 2 a 1; 10x15 → 10 por 15; "em 10x" → 10 vezes
  t = t.replace(/(?<![\p{L}\d.,/-])(\d{1,4})\s?[-–]\s?(\d{1,4})(?![\d/-]|[.,]\d|\p{L})/gu, (m, a, b) => +b > +a ? `${a} a ${b}` : m);
  t = t.replace(/(?<![\p{L}\d,.])(\d{1,4})\s?[x×]\s?(\d{1,4})(?![\p{L}\d])/gu, (m, a, b, pos, tudo) =>
    `${a} ${+a < 10 && +b < 10 && /(placar|venceu|vence|ganh|perde|empat|vitória|derrot|gole|jogo)[^.!?]*$/iu.test(tudo.slice(0, pos)) ? "a" : "por"} ${b}`);
  t = t.replace(/(?<![\p{L}\d,.])(\d{1,3})x(?![\p{L}\d])/gu, (_, n) => `${n} ${ehUm(n) ? "vez" : "vezes"}`);
  t = t.replace(/(^|[\s(])[-−](?=\d)/g, "$1menos ");

  t = t.replace(/(\d) por (\d+ =)/g, "$1 vezes $2");

  // porcentagem, "por quilo", unidades
  t = t.replace(/(\d+(?:,\d+)?)\s?%/g, "$1 por cento");
  t = t.replace(new RegExp(`(\\d|reais|real|centavos?|euros?|dólar(?:es)?|quilômetros?)\\/(${maisLonga(POR_UNIDADE)})${FIM}`, "gu"), (m, a, u) =>
    a === "quilômetros" || a === "quilômetro" || /\d/.test(a) && u !== "dia" && u !== "mês" && u !== "ano" && u !== "semana" ? m : `${a} por ${POR_UNIDADE[u]}`);
  t = t.replace(/(\p{L}s)\/(dia|mês|ano|semana|hora|pessoa)(?!\p{L})/gu, "$1 por $2");
  t = t.replace(RE_UNIDADE, (_, n, u) => `${n} ${UNIDADES[u][ehUm(n) ? 0 : 1]}`);

  // frações simples: 1/2 xícara → meia xícara; 3/4 → três quartos
  t = t.replace(new RegExp(`${INICIO}1\\/2(?![\\d/]) ?(\\p{L}*)`, "gu"), (_, p) => `${feminina(p, false) ? "meia" : "meio"}${p ? " " + p : ""}`);
  const PARTES = { 3: "terço", 4: "quarto", 5: "quinto", 6: "sexto", 7: "sétimo", 8: "oitavo", 9: "nono", 10: "décimo" };
  t = t.replace(new RegExp(`${INICIO}([1-9])\\/(10|[3-9])(?![\\d/])`, "gu"), (m, a, b) =>
    +a < +b ? `${a} ${PARTES[b]}${a === "1" ? "" : "s"}` : m);

  // ponto entre dígitos (versão, nota): o espeak o ignora e a frase quebraria ali
  t = t.replace(/(?<=\d)\.(?=\d)/g, " ponto ");

  // gênero: 2 maçãs → duas maçãs; 1.200 pessoas → mil e duzentas pessoas; às 2 → às duas
  t = t.replace(/(?<![\p{L}\d,.]|\d )(\d{1,6})( mil)?(?= (\p{L}+)(?: (\p{L}+))?)/gu, (m, n, mil, p1, p2, pos, tudo) => {
    const ano = !mil && /^(19|20)\d\d$/.test(n) && /(^|\s)(em|de|desde|até|anos?)\s$/i.test(tudo.slice(0, pos));
    return ano ? m : noGenero(mil ? n + "000" : n, p1, p2) ?? m;
  });
  t = t.replace(/(?<!\p{L})(às|as|das|nas|pelas) (1|2|21|22)(?![\d,]|\p{L}| de \p{L}| (?:por cento|milh|bilh))/giu, (_, a, n) => `${a} ${extensoFeminino(+n)}`);

  // símbolos soltos
  t = t.replace(/\s&\s/g, " e ").replace(/([!?…])\s[–—-]\s/g, "$1 ").replace(/[^\S\n][–—-]\s/g, ", ");

  return t.replace(/[^\S\n]+/g, " ").replace(/ ?\n ?/g, "\n").trim();
}

// ---------- frases ----------
// Fim de frase: pontuação (com aspas ou parêntese que a fecham) seguida de espaço ou do fim. Ponto colado
// na letra seguinte não conta (www.gov.br), a não ser que a próxima palavra comece com maiúscula ("fim.Outra").
const RE_FIM_FRASE = /(?:[!?…]|\.{2,})+["'”’)\]]*(?:\s+|(?=\p{L}))|\.["'”’)\]]*\s+|(?<=\p{Ll})\.(?=\p{Lu}\p{Ll})/gu;

// Onde uma frase longa pode ser cortada, do melhor para o pior: ponto e vírgula, vírgula, conjunção, espaço.
const CORTES = [/(?<=[;:])\s+/g, /(?<=,)\s+/g, /\s+(?=(?:e|ou|mas|que|porque|quando|onde|enquanto|para|com|sem|por)\s)/g, /\s+/g];

/** Corta a frase longa perto do meio, e não no limite: assim não sobra um pedaço de duas palavras no fim. */
function cortar(s, max) {
  if (s.length <= max) return [s];
  for (const re of CORTES) {
    let melhor = null;
    for (const m of s.matchAll(re)) {
      const depois = m.index + m[0].length, menor = Math.min(m.index, s.length - depois);
      if (menor >= s.length * 0.2 && (!melhor || menor > melhor.menor)) melhor = { menor, i: m.index, depois };
    }
    if (!melhor) continue;
    const a = s.slice(0, melhor.i), b = s.slice(melhor.depois);
    // sem pontuação no corte, a vírgula mantém a entonação de frase que continua
    return [...cortar(/[,;:]$/.test(a) ? a : a + ",", max), ...cortar(b, max)];
  }
  return [s];
}

/** Divide em frases; as muito longas são cortadas em pontos naturais. A última frase de cada linha,
 *  menos a do fim do texto, termina em "\n": é o que diz a pausaApos que ali acaba um parágrafo ou item. */
export function dividirFrases(texto, max = 220) {
  const linhas = [];
  for (const bloco of texto.split(/\n+/)) {
    const soltas = [], frases = [];
    let de = 0;
    for (const m of bloco.matchAll(RE_FIM_FRASE)) { soltas.push(bloco.slice(de, m.index + m[0].length)); de = m.index + m[0].length; }
    soltas.push(bloco.slice(de));
    for (const f of soltas) if (/[\p{L}\d]/u.test(f)) frases.push(...cortar(f.trim(), max));
    if (frases.length) linhas.push(frases);
  }
  return linhas.flatMap((l, i) => i < linhas.length - 1 ? [...l.slice(0, -1), l.at(-1) + "\n"] : l);
}
