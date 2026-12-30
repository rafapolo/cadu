// Acabamento do áudio gerado, compartilhado pelo navegador (worker) e pelo CLI. Funções puras.

// Começo de frase que muda de assunto ou contrapõe: o locutor respira antes.
const VIRADA = /^(?:mas|porém|contudo|entretanto|no entanto|já|agora|além disso|por outro lado|enquanto isso|por fim|em resumo|ou seja)(?!\p{L})/iu;

/** Silêncio depois da frase, em segundos, conforme a pontuação final: pergunta e exclamação
 *  respiram mais que ponto; pedaço de frase longa quebrado na vírgula quase não pausa. Fim de linha
 *  (o "\n" que dividirFrases deixa na última frase do parágrafo, título ou item) pausa mais.
 *  Entre frases, varia com o contexto: depois de frase curta respira menos, depois de longa, mais, e
 *  também antes de virada de assunto (`seguinte`). Pausa sempre igual soa a máquina. */
export function pausaApos(frase, seguinte = "") {
  const base = pausaBase(frase), t = frase.trimEnd();
  if (!seguinte || /[,;:]$/.test(t)) return base;
  const tamanho = 0.8 + 0.45 * Math.min(1, Math.max(0, t.length - 15) / 120); // 0,8 em "Sim." a 1,25 a partir de 135 letras
  return base * tamanho + (VIRADA.test(seguinte.trimStart()) ? 0.12 : 0);
}

function pausaBase(frase) {
  if (frase.endsWith("\n")) return Math.max(0.55, pausaBase(frase.trimEnd()));
  const fim = frase.trimEnd().slice(-1);
  if (fim === "…") return 0.5;
  if (fim === "?" || fim === "!") return 0.4;
  if (fim === ".") return 0.32;
  if (fim === "," || fim === ";" || fim === ":") return 0.12;
  return 0.25;
}

const NUMERO = /(?<!\p{L})(?:(?:vinte|trinta|(?:quar|cinqu|sess|set|oit|nov)enta|cem|cento|(?:duz|trez|quatroc|quinh|seisc|setec|oitoc|novec)ent[oa]s|mil|milhão|milhões|bilhão|bilhões|vírgula|por cento)|\p{Lu}{2,})(?!\p{L})/gu;

/** Fator de duração da frase: número grande, porcentagem e sigla pedem fala um pouco mais lenta, até 5%. */
export const ritmo = frase => 1 + 0.0125 * Math.min(4, frase.match(NUMERO)?.length ?? 0);

/** Biquad (fórmulas do Audio EQ Cookbook, de R. Bristow-Johnson), aplicado no próprio buffer. */
function filtrar(pcm, sr, tipo, hz, q, db = 0) {
  const w = 2 * Math.PI * hz / sr, c = Math.cos(w), al = Math.sin(w) / (2 * q), A = 10 ** (db / 40), r = 2 * Math.sqrt(A) * al;
  const [b0, b1, b2, a0, a1, a2] =
    tipo === "grave" ? [(1 + c) / 2, -(1 + c), (1 + c) / 2, 1 + al, -2 * c, 1 - al] : // corta abaixo de hz
    tipo === "sino" ? [1 + al * A, -2 * c, 1 - al * A, 1 + al / A, -2 * c, 1 - al / A] :
    [A * (A + 1 + (A - 1) * c + r), -2 * A * (A - 1 + (A + 1) * c), A * (A + 1 + (A - 1) * c - r), // prateleira de agudos
      A + 1 - (A - 1) * c + r, 2 * (A - 1 - (A + 1) * c), A + 1 - (A - 1) * c - r];
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  for (let i = 0; i < pcm.length; i++) {
    const x = pcm[i], y = (b0 * x + b1 * x1 + b2 * x2 - a1 * y1 - a2 * y2) / a0;
    x2 = x1; x1 = x; y2 = y1; y1 = y; pcm[i] = y;
  }
}

const GANHO = 10 ** (12 / 20), TETO = 0.84; // leva a fala a cerca de −16 LUFS, sem passar de −1,5 dBFS

/** Finalização de locução, no próprio buffer: a voz sai do modelo baixa (−23 LUFS) e abafada. Tira o ronco
 *  grave, limpa o "caixote", abre a nitidez, comprime de leve (2,5:1) e sobe o volume com limitador. O ganho
 *  é fixo: as frases já saem com volume parecido, e assim a diferença natural entre elas fica. */
export function masterizar(pcm, sr) {
  filtrar(pcm, sr, "grave", 70, 0.707);
  filtrar(pcm, sr, "sino", 250, 1, -2);
  filtrar(pcm, sr, "sino", 3500, 0.9, 4);
  filtrar(pcm, sr, "agudos", 7000, 0.707, 2);
  const sobe = Math.exp(-1 / (0.008 * sr)), desce = Math.exp(-1 / (0.12 * sr));
  let env = 0;
  for (let i = 0; i < pcm.length; i++) {
    const a = Math.abs(pcm[i]);
    env = a + (env - a) * (a > env ? sobe : desce);
    pcm[i] *= GANHO * (env > 0.063 ? (env / 0.063) ** -0.6 : 1); // acima de −24 dBFS, 2,5:1
  }
  // limitador com antecipação: o ganho já está baixo quando o pico chega, e volta aos poucos
  const n = Math.round(sr * 0.002), volta = Math.exp(-1 / (0.05 * sr)), g = new Float32Array(pcm.length);
  for (let i = pcm.length - 1, m = 1; i >= 0; i--) { // desce em rampa nos n anteriores ao pico
    const alvo = Math.min(1, TETO / Math.abs(pcm[i] || 1e-9));
    m = Math.min(alvo, m + 1 / n); g[i] = m;
  }
  for (let i = 0, m = 1; i < pcm.length; i++) { m = Math.min(g[i], 1 - (1 - m) * volta); pcm[i] *= m; }
  return pcm;
}

/** Rampa de entrada e saída (ms) no próprio buffer: evita o estalo de começar/terminar fora do zero. */
export function suavizar(pcm, sr, ms = 8) {
  const n = Math.min(Math.round(sr * ms / 1000), pcm.length >> 1);
  for (let i = 0; i < n; i++) {
    const g = i / n;
    pcm[i] *= g;
    pcm[pcm.length - 1 - i] *= g;
  }
  return pcm;
}
