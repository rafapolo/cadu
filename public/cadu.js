// cadu: voz pt-BR (Piper, voz "cadu") rodando 100% no navegador.
//
//   import { falar } from "./cadu.js";
//   botao.onclick = () => falar("Olá! Tudo bem?");
//
// ou, com controle:
//   const voz = new Cadu({ modelo: "int8", aoProgresso: p => console.log(p) });
//   await voz.pronto;
//   await voz.falar(texto, { velocidade: 1.1, aoFrase: (i, frase) => {} });
//   voz.pausar(); voz.continuar(); voz.parar();

import { normalizar, dividirFrases } from "./normalizar.js";
export { normalizar, dividirFrases };

export class Cadu {
  #worker; #ctx = null; #fontes = new Set(); #id = 0; #fala = null;

  /** @param {{modelo?: "int8"|"fp32", aoProgresso?: (p:{rotulo:string,n:number,total:number})=>void}} [opcoes] */
  constructor({ modelo = "int8", aoProgresso } = {}) {
    this.#worker = new Worker(new URL("./cadu-worker.js", import.meta.url), { type: "module" });
    this.info = null;
    this.pronto = new Promise((ok, erro) => {
      this.#worker.onmessage = ({ data: m }) => {
        if (m.tipo === "progresso") aoProgresso?.(m);
        else if (m.tipo === "pronto") { this.info = m; ok(m); }
        else if (m.tipo === "erro" && !this.info) erro(new Error(m.mensagem));
        else this.#mensagem(m);
      };
      this.#worker.onerror = e => erro(new Error(e.message || "falha ao iniciar o worker"));
    });
    this.#worker.postMessage({ tipo: "iniciar", modelo });
  }

  get estado() {
    if (!this.#fala) return "parado";
    return this.#ctx?.state === "suspended" ? "pausado" : "falando";
  }

  /**
   * Lê o texto em voz alta, frase por frase (começa a tocar assim que a 1ª frase fica pronta).
   * Resolve quando termina ou é interrompido.
   * @param {string} texto
   * @param {{velocidade?: number, aoFrase?: (i:number, frase:string)=>void, normalizar?: boolean}} [opcoes]
   */
  async falar(texto, { velocidade = 1, aoFrase, normalizar: norm = true } = {}) {
    this.parar();
    this.#ctx ??= new AudioContext();
    if (this.#ctx.state === "suspended") await this.#ctx.resume(); // precisa vir de um clique
    await this.pronto;
    const frases = dividirFrases(norm ? normalizar(texto) : texto);
    if (!frases.length) return { primeiroSom: 0, tempoReal: 0, frases };
    const id = ++this.#id, inicio = performance.now();
    return new Promise((resolve, reject) => {
      this.#fala = { id, frases, aoFrase, resolve, reject, quando: this.#ctx.currentTime + 0.05,
        restantes: frases.length, inicio, primeiroSom: null, geracao: 0, audio: 0 };
      this.#worker.postMessage({ tipo: "falar", id, frases, velocidade });
    });
  }

  pausar() { if (this.#ctx?.state === "running") return this.#ctx.suspend(); }
  continuar() { if (this.#ctx?.state === "suspended") return this.#ctx.resume(); }

  parar() {
    const f = this.#fala;
    this.#fala = null;
    this.#worker.postMessage({ tipo: "parar" });
    for (const s of this.#fontes) { s.onended = null; try { s.stop(); } catch {} }
    this.#fontes.clear();
    if (this.#ctx?.state === "suspended") this.#ctx.resume();
    f?.resolve(this.#resumo(f, true));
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
    src.buffer = buf; src.connect(ctx.destination);
    f.quando = Math.max(f.quando, ctx.currentTime + 0.02);
    src.start(f.quando);
    f.geracao += m.segundos; f.audio += buf.duration;
    f.primeiroSom ??= (performance.now() - f.inicio) / 1000;
    if (f.aoFrase) {
      const marca = f.quando, i = m.i;
      const vigiar = () => {
        if (this.#fala !== f) return;
        if (ctx.currentTime >= marca) f.aoFrase(i, f.frases[i]);
        else requestAnimationFrame(vigiar);
      };
      vigiar();
    }
    f.quando += buf.duration + 0.2;
    this.#fontes.add(src);
    src.onended = () => {
      this.#fontes.delete(src);
      if (--f.restantes === 0 && this.#fala === f) { this.#fala = null; f.resolve(this.#resumo(f)); }
    };
  }
}

let padrao;
/** Atalho: lê o texto com uma instância compartilhada (modelo int8). */
export function falar(texto, opcoes) { return (padrao ??= new Cadu()).falar(texto, opcoes); }
