// cadu: voz pt-BR (Piper, voz "cadu", int8) rodando 100% no navegador.
//
//   import { falar } from "./cadu.js";
//   botao.onclick = () => falar("Olá! Tudo bem?");
//
// ou, com controle:
//   const voz = new Cadu({ aoProgresso: p => console.log(p) });
//   await voz.pronto;
//   await voz.falar(texto, { velocidade: 1.1, aoFrase: (i, frase) => {} });
//   voz.velocidade = 1.3; // vale na hora, mesmo no meio da leitura
//   voz.pausar(); voz.continuar(); voz.parar();

import { normalizar, dividirFrases } from "./normalizar.js";
import { pausaApos } from "./audio.js";
export { normalizar, dividirFrases };

/** Texto de uma query string. Aceita as duas formas:
 *  - `?b64=<base64url do UTF-8>`: a gerada pelo botão de link (curta, sem caracteres a escapar);
 *  - `?fala=<texto>`: legível; pega o resto inteiro da URL, para o texto poder ter "&" e "?",
 *    "+" vira espaço e um "%" solto não quebra (fica como veio).
 *  Base64 inválido conta como ausente. */
export function textoDaUrl(search) {
  const i = search.search(/[?&]fala=/);
  const b = (i < 0 ? search : search.slice(0, i)).match(/[?&]b64=([A-Za-z0-9_-]+)/);
  if (b) {
    try {
      const s = b[1].replace(/-/g, "+").replace(/_/g, "/");
      const bin = atob(s + "=".repeat(-s.length & 3));
      return new TextDecoder("utf-8", { fatal: true }).decode(Uint8Array.from(bin, c => c.charCodeAt(0))).trim();
    } catch { if (i < 0) return ""; }
  }
  if (i < 0) return "";
  const t = search.slice(i + 6).replace(/\+/g, " ");
  try { return decodeURIComponent(t).trim(); } catch { return t.trim(); }
}

/** Link para a página `base` (sem query/hash antigos) que já fala `texto`, em base64url. */
export function urlDaFala(texto, base) {
  const u = new URL(base);
  let bin = "";
  for (const byte of new TextEncoder().encode(texto)) bin += String.fromCharCode(byte);
  const b64 = btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  return u.origin + u.pathname + "?b64=" + b64;
}

export class Cadu {
  #worker; #ctx = null; #an = null; #fontes = new Set(); #id = 0; #fala = null; #velocidade = 1;

  /** @param {{aoProgresso?: (p:{etapa:"baixando"|"preparando", n?:number, total?:number})=>void, pronuncia?: Record<string,string>}} [opcoes]
   *  pronuncia: nomes e termos do projeto, { "Xuxa Lab": "xúxa léb" }; a tela continua com o texto original.
   *  aoProgresso: bytes carregados de todos os arquivos (n de total) e depois a etapa "preparando". */
  constructor({ aoProgresso, pronuncia } = {}) {
    this.info = null;
    this.pronto = new Promise((ok, erro) => {
      // O WebKit às vezes falha ao subir o worker logo depois de outro (recarregar a página): a memória
      // WASM compartilhada do anterior ainda não foi liberada. Tenta de novo, com espera crescente.
      const criar = tentativa => {
        this.#worker = new Worker(new URL("./cadu-worker.js", import.meta.url), { type: "module" });
        this.#worker.onmessage = ({ data: m }) => {
          if (m.tipo === "progresso") aoProgresso?.(m);
          else if (m.tipo === "pronto") { this.info = m; ok(m); }
          else if (m.tipo === "erro" && !this.info) erro(new Error(m.mensagem));
          else this.#mensagem(m);
        };
        this.#worker.onerror = e => {
          if (this.info) return;
          this.#worker.terminate();
          if (tentativa < 3) setTimeout(() => criar(tentativa + 1), 300 * (tentativa + 1));
          else erro(new Error(e.message || "falha ao iniciar o worker"));
        };
        this.#worker.postMessage({ tipo: "iniciar", pronuncia });
      };
      criar(0);
    });
    addEventListener("pagehide", () => this.#worker.terminate()); // libera memória e threads ao sair/recarregar
  }

  get estado() {
    if (!this.#fala) return "parado";
    return this.#ctx?.state === "suspended" ? "pausado" : "falando";
  }

  get velocidade() { return this.#velocidade; }

  /** Muda a velocidade (0.7–1.5). No meio da leitura, regera a partir da frase que está tocando. */
  set velocidade(v) {
    this.#velocidade = v;
    const f = this.#fala;
    if (!f) return;
    this.#pararFontes();
    f.id = ++this.#id;
    f.quando = this.#ctx.currentTime + 0.05;
    f.restantes = f.frases.length - f.tocando;
    this.#worker.postMessage({ tipo: "falar", id: f.id, frases: f.frases, de: f.tocando, velocidade: v });
  }

  /** AnalyserNode por onde passa toda a fala (para desenhar espectro/forma de onda); null antes do 1º falar(). */
  get analisador() { return this.#an; }

  /**
   * Lê o texto em voz alta, frase por frase (começa a tocar assim que a 1ª frase fica pronta).
   * Resolve quando termina ou é interrompido.
   * @param {string} texto
   * @param {{velocidade?: number, aoFrase?: (i:number, frase:string)=>void, normalizar?: boolean}} [opcoes]
   */
  async falar(texto, { velocidade = this.#velocidade, aoFrase, normalizar: norm = true } = {}) {
    this.parar();
    this.#velocidade = velocidade;
    if (!this.#ctx) {
      this.#ctx = new AudioContext();
      this.#an = this.#ctx.createAnalyser();
      this.#an.fftSize = 2048;
      this.#an.connect(this.#ctx.destination);
    }
    if (this.#ctx.state === "suspended") await this.#ctx.resume(); // precisa vir de um clique
    await this.pronto;
    const frases = dividirFrases(norm ? normalizar(texto) : texto);
    if (!frases.length) return { primeiroSom: 0, tempoReal: 0, frases };
    const id = ++this.#id, inicio = performance.now();
    return new Promise((resolve, reject) => {
      this.#fala = { id, frases, aoFrase, resolve, reject, quando: this.#ctx.currentTime + 0.05, tocando: 0,
        restantes: frases.length, inicio, primeiroSom: null, geracao: 0, audio: 0 };
      this.#worker.postMessage({ tipo: "falar", id, frases, velocidade: this.#velocidade });
    });
  }

  pausar() { if (this.#ctx?.state === "running") return this.#ctx.suspend(); }
  continuar() { if (this.#ctx?.state === "suspended") return this.#ctx.resume(); }

  /** Para e libera o worker (memória do modelo e threads). A instância não pode mais ser usada. */
  fechar() {
    this.parar();
    this.#worker.terminate();
    this.#ctx?.close();
  }

  parar() {
    const f = this.#fala;
    this.#fala = null;
    this.#worker.postMessage({ tipo: "parar" });
    this.#pararFontes();
    if (this.#ctx?.state === "suspended") this.#ctx.resume();
    f?.resolve(this.#resumo(f, true));
  }

  #pararFontes() {
    for (const s of this.#fontes) { s.onended = null; try { s.stop(); } catch {} }
    this.#fontes.clear();
  }

  #resumo(f, interrompido = false) {
    return { primeiroSom: f.primeiroSom, tempoReal: f.audio / (f.geracao || 1), frases: f.frases, interrompido };
  }

  #mensagem(m) {
    const f = this.#fala;
    if (!f || m.id !== f.id) return;
    if (m.tipo === "erro") { this.#fala = null; f.reject(new Error(m.mensagem)); return; }
    if (m.tipo !== "audio") return;
    const ctx = this.#ctx, sr = this.info.sr;
    const buf = ctx.createBuffer(1, m.pcm.length, sr);
    buf.copyToChannel(m.pcm, 0);
    const src = ctx.createBufferSource();
    src.buffer = buf; src.connect(this.#an);
    f.quando = Math.max(f.quando, ctx.currentTime + 0.02);
    src.start(f.quando);
    f.geracao += m.segundos; f.audio += buf.duration;
    f.primeiroSom ??= (performance.now() - f.inicio) / 1000;
    // Marca a frase que está tocando: libera o worker a gerar a próxima (ele fica só ADIANTE frases
    // à frente), permite retomar dela ao mudar a velocidade e avisa aoFrase.
    // setTimeout em vez de requestAnimationFrame: rAF para em aba de fundo e travaria a geração.
    const marca = f.quando, i = m.i, id = f.id;
    const vigiar = () => {
      if (this.#fala !== f || f.id !== id) return;
      const falta = marca - ctx.currentTime;
      if (falta > 0) { setTimeout(vigiar, Math.max(10, falta * 1000)); return; }
      f.tocando = i;
      this.#worker.postMessage({ tipo: "tocando", id, i });
      f.aoFrase?.(i, f.frases[i]);
    };
    vigiar();
    f.quando += buf.duration + pausaApos(f.frases[i], f.frases[i + 1]) / this.#velocidade;
    this.#fontes.add(src);
    src.onended = () => {
      this.#fontes.delete(src);
      if (--f.restantes === 0 && this.#fala === f) { this.#fala = null; f.resolve(this.#resumo(f)); }
    };
  }
}

let padrao;
/** Atalho: lê o texto com uma instância compartilhada. */
export function falar(texto, opcoes) { return (padrao ??= new Cadu()).falar(texto, opcoes); }
