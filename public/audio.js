// Acabamento do áudio gerado, compartilhado pelo navegador (worker) e pelo CLI. Funções puras.

/** Silêncio depois da frase, em segundos, conforme a pontuação final: pergunta e exclamação
 *  respiram mais que ponto; pedaço de frase longa quebrado na vírgula quase não pausa. Fim de linha
 *  (o "\n" que dividirFrases deixa na última frase do parágrafo, título ou item) pausa mais. */
export function pausaApos(frase) {
  if (frase.endsWith("\n")) return Math.max(0.55, pausaApos(frase.trimEnd()));
  const fim = frase.trimEnd().slice(-1);
  if (fim === "…") return 0.5;
  if (fim === "?" || fim === "!") return 0.4;
  if (fim === ".") return 0.32;
  if (fim === "," || fim === ";" || fim === ":") return 0.12;
  return 0.25;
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
