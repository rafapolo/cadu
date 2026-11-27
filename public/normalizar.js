// Normalização de texto pt-BR para o Piper/espeak-ng + divisão em frases.
// Função pura, sem dependências: roda no navegador e no Node (testes).

const ABREVIACOES = {
  "Sr.": "senhor", "Sra.": "senhora", "Srta.": "senhorita", "Dr.": "doutor", "Dra.": "doutora",
  "Prof.": "professor", "Profa.": "professora", "Eng.": "engenheiro", "Av.": "avenida",
  "etc.": "etcétera", "p.ex.": "por exemplo", "Ltda.": "limitada", "Cia.": "companhia",
  "pág.": "página", "págs.": "páginas", "tel.": "telefone", "aprox.": "aproximadamente",
  "obs.": "observação", "séc.": "século", "V.Exa.": "vossa excelência",
};
const MESES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto",
  "setembro", "outubro", "novembro", "dezembro"];
const ORDINAIS = ["", "primeir", "segund", "terceir", "quart", "quint", "sext", "sétim", "oitav", "non", "décim"];
const UNIDADES = { km: ["quilômetro", "quilômetros"], kg: ["quilo", "quilos"], g: ["grama", "gramas"],
  m: ["metro", "metros"], cm: ["centímetro", "centímetros"], ml: ["mililitro", "mililitros"],
  l: ["litro", "litros"], "km/h": ["quilômetro por hora", "quilômetros por hora"] };

const esc = s => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
const um = n => /^0*1$/.test(n);

export function normalizar(texto) {
  let t = " " + texto.replace(/\s+/g, " ").trim() + " ";

  // abreviações (antes de dividir frases, para o ponto não quebrar a frase)
  for (const [ab, ext] of Object.entries(ABREVIACOES))
    t = t.replace(new RegExp(`(^|[\\s(])${esc(ab)}(?=\\s|$)`, "g"), `$1${ext}`);
  t = t.replace(/\bn[º°.]\s*(?=\d)/gi, "número ");

  // separador de milhar: 1.500 → 1500 (não mexe em 3.5)
  t = t.replace(/\b\d{1,3}(?:\.\d{3})+(?!\d)/g, m => m.replace(/\./g, ""));

  // dinheiro: R$ 3,50 → 3 reais e 50 centavos
  t = t.replace(/R\$\s?(\d+)(?:,(\d{2}))?/g, (_, r, c) => {
    const reais = `${r} ${um(r) ? "real" : "reais"}`;
    if (!c || c === "00") return reais;
    const cents = `${+c} ${+c === 1 ? "centavo" : "centavos"}`;
    return r === "0" ? cents : `${reais} e ${cents}`;
  });

  // datas: 25/12/2026 → 25 de dezembro de 2026; "dia 1/5" → dia primeiro de maio.
  // d/m sem ano só vira data depois de "dia"/"em"/"até"/"desde" (senão "1/2 xícara" virava data).
  const data = (m, d, mes, a) => {
    if (+mes < 1 || +mes > 12 || +d < 1 || +d > 31) return m;
    return `${+d === 1 ? "primeiro" : +d} de ${MESES[+mes - 1]}${a ? ` de ${a.length === 2 ? "20" + a : a}` : ""}`;
  };
  t = t.replace(/\b(\d{1,2})\/(\d{1,2})\/(\d{2}|\d{4})\b/g, data);
  t = t.replace(/\b(dia|em|até|desde) (\d{1,2})\/(\d{1,2})\b/gi, (m, p, d, mes) => `${p} ${data(`${d}/${mes}`, d, mes)}`);

  // horas: 14h, 14h30, 14:30 → 14 horas e 30
  t = t.replace(/\b(\d{1,2})(?:h|:)(\d{2})(?:min)?\b/g, (m, h, mi) =>
    +h > 23 || +mi > 59 ? m : `${+h} ${+h === 1 ? "hora" : "horas"}${+mi ? ` e ${+mi}` : ""}`);
  t = t.replace(/\b(\d{1,2})h\b/g, (m, h) => +h > 23 ? m : `${+h} ${+h === 1 ? "hora" : "horas"}`);

  // porcentagem, ordinais e unidades
  t = t.replace(/(\d+(?:,\d+)?)\s?%/g, "$1 por cento");
  t = t.replace(/\b(\d{1,2})\s?([ºª])/g, (m, n, g) => +n >= 1 && +n <= 10 ? ORDINAIS[+n] + (g === "º" ? "o" : "a") : m);
  t = t.replace(/\b(\d+(?:,\d+)?)\s?(km\/h|km|kg|cm|ml|g|m|l)\b/g, (_, n, u) => `${n} ${UNIDADES[u][um(n) ? 0 : 1]}`);

  // símbolos soltos
  t = t.replace(/\s&\s/g, " e ").replace(/[«»“”"]/g, "").replace(/\s[–—-]\s/g, ", ");

  return t.replace(/\s+/g, " ").trim();
}

// Divide em frases; frases muito longas são quebradas em vírgula/ponto e vírgula.
export function dividirFrases(texto, max = 220) {
  const frases = [];
  for (const bloco of texto.split(/\n+/)) {
    for (const f of bloco.match(/[^.!?…]+(?:[.!?…]+|$)/g) ?? []) {
      const s = f.trim();
      if (!s) continue;
      if (s.length <= max) { frases.push(s); continue; }
      let atual = "";
      for (const parte of s.split(/(?<=[,;:])\s+/)) {
        if (atual && (atual + " " + parte).length > max) { frases.push(atual); atual = parte; }
        else atual = atual ? atual + " " + parte : parte;
      }
      if (atual) frases.push(atual);
    }
  }
  return frases;
}
