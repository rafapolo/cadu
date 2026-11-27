# cadu

Voz pt-BR (Piper, voz **cadu**) rodando 100% no navegador, sem servidor de TTS.

```js
import { falar } from "./cadu.js";
botao.onclick = () => falar("O Dr. Silva chegou às 14h30. Custa R$ 3,50!");
```

## Rodar

```bash
bash scripts/build.sh                    # baixa modelo, onnxruntime-web e fonemizador; quantiza; enxuga o espeak
python3 scripts/servir.py                # http://localhost:8931 (1 thread)
python3 scripts/servir.py --threads      # com COOP/COEP → multithread (~3× mais rápido)
npm test                                 # testes do normalizador
```

O build precisa de `curl`, `python3` e `uv`.

## Sem servidor (duplo clique)

`python3 scripts/build_arquivo.py`, que o `build.sh` já roda no final, gera **`dist/cadu.html`**: um arquivo único de 53 MB que abre via `file://` e funciona offline. O modelo, o onnxruntime e o fonemizador vão embutidos em base64.

Comparado com a versão servida, há três diferenças. Ele roda na thread principal, porque `file://` bloqueia worker em módulo. Usa só 1 thread, ~8× tempo real, já que não há `crossOriginIsolated`. E não tem cache: tudo carrega da memória a cada abertura, em ~1,3 s.

| | `public/` com servidor estático | `dist/cadu.html` |
|---|---|---|
| Precisa de servidor | estático, qualquer um, sem backend de TTS | não |
| Download | ~21,5 MB (brotli), cacheado | 53 MB, um arquivo |
| Worker / threads | sim / até 4 com `--threads` | não / 1 |
| 1º som (M4) | 0,15–0,5 s | ~0,5 s |

## API

```js
import { Cadu, falar, normalizar, dividirFrases } from "./cadu.js";

const voz = new Cadu({ modelo: "int8", aoProgresso: p => console.log(p.rotulo, p.n, p.total) });
await voz.pronto;                     // { segundos, sr, threads, modelo }
const r = await voz.falar(texto, {
  velocidade: 1.1,                    // 0.7–1.5
  aoFrase: (i, frase) => {},          // chamada quando a frase i começa a tocar
});                                   // { primeiroSom, tempoReal, frases, interrompido }
voz.pausar(); voz.continuar(); voz.parar(); voz.estado; // "parado" | "falando" | "pausado"
```

- `falar()` precisa ser chamada a partir de um clique na primeira vez, porque o navegador só libera o áudio depois de um gesto do usuário.
- A fonemização e a inferência rodam num Web Worker (`cadu-worker.js`), então a página não trava.
- O texto é lido frase por frase: a 1ª toca enquanto a 2ª é gerada.
- O modelo fica no Cache API depois do 1º download. Se trocar algum arquivo de `public/models` ou `public/vendor`, suba a constante `CACHE` em `cadu-worker.js`, senão o navegador continua usando a cópia antiga.

## O que foi otimizado

| | antes (página do Desktop) | agora |
|---|---|---|
| Modelo | fp32, 63 MB | **int8, 23 MB** (brotli 18 MB) |
| Fonemizador espeak-ng | 18,1 MB (≈100 línguas) | **0,74 MB** (só pt-BR, fonemas idênticos) |
| onnxruntime-web | 1.18, CDN | 1.31.1 local, só backend WASM (14,9 MB, brotli 2,8 MB) |
| **Download total (brotli)** | ~80 MB | **~21,5 MB** |
| Thread principal | inferência travava a UI | Web Worker |
| Fonemizador | baixado e recompilado por frase | compilado 1×, uma instância por texto |
| 1º som (M4, 1 thread) | 0,59 s | 0,39–0,49 s |
| 1º som (M4, 4 threads) | — | **0,15–0,21 s**, 23–28× tempo real |
| Texto | cru | normalizado: R$, horas, datas, %, ordinais, unidades, abreviações |

### Quantização

Usei `scripts/quantizar.py`: int8 dinâmico, por canal, **só no encoder de texto (`enc_p`) e no `flow`**. O vocoder (`dec`) e o preditor de duração (`dp`) ficam em fp32.

| variante | tamanho | distância ao fp32 (mel + DTW) |
|---|---|---|
| variação natural (fp32 vs fp32 com ruído) | 63 MB | 0,144 (referência) |
| int8 em tudo | 19 MB | 0,232 (1,6× a variação natural) |
| **int8 só em enc_p + flow** | **23 MB** | **0,083 (0,57×)** |

O que mais pesa é manter o **vocoder** em fp32. Tirar só o preditor de duração da quantização quase não muda nada (1,57×). Em todas as variantes int8, a duração da fala varia um pouco. Esses números são uma métrica objetiva, mas a escolha final deve ser feita ouvindo: a demo tem um seletor int8/fp32. Para reproduzir: `uv run --with onnx --with onnxruntime --with piper-tts --with soundfile python scripts/testar_quantizacao.py`, que grava os `.wav` em `build/quant/`. No navegador, o int8 tem a mesma velocidade do fp32 (8,5× contra 8,2× com 1 thread). O ganho dele é só no download. O `fp32` continua disponível com `new Cadu({ modelo: "fp32" })`, para comparar.

### Threads

O WASM só usa várias threads se a página estiver em `crossOriginIsolated`, o que exige os headers COOP/COEP. Isso é detectado automaticamente: sem os headers, roda com 1 thread, que já é ~8× tempo real. Atenção: o `COEP: require-corp` exige que os recursos de outras origens também mandem CORP/CORS.

## Estrutura

```
public/
  cadu.js            API (classe Cadu + falar)
  cadu-worker.js     worker: espeak-ng WASM + onnxruntime-web
  normalizar.js      normalização pt-BR + divisão em frases (função pura)
  index.html         demo
  models/            cadu-int8.onnx, cadu-fp32.onnx, cadu.json, MODEL_CARD   (gerados pelo build)
  vendor/ort/        onnxruntime-web 1.31.1 (WASM)                            (gerado)
  vendor/piper/      piper_phonemize (espeak-ng) só com pt-BR                 (gerado)
scripts/
  build.sh           prepara tudo
  quantizar.py       int8 em enc_p + flow
  enxugar_espeak.py  reempacota o .data do emscripten só com pt-BR
  testar_quantizacao.py  comparação fp32 × int8 (diagnóstico)
  servir.py          servidor estático com MIME certo e --threads
tests/normalizar.test.mjs
```

## Licenças

- **Voz cadu**: dataset CC0 ([MODEL_CARD](public/models/MODEL_CARD)). O modelo vem de [rhasspy/piper-voices](https://huggingface.co/rhasspy/piper-voices/tree/main/pt/pt_BR/cadu/medium).
- **espeak-ng / piper_phonemize**: **GPL-3.0**. Distribuir o `.wasm` e o `.data` num site conta como distribuição, então o código-fonte dessa parte precisa estar disponível.
- **onnxruntime-web**: MIT.

## Próximos passos possíveis

- **onnxruntime com build reduzido**, só com os operadores do modelo. O `.wasm` cairia de 14,9 MB para alguns MB, mas isso exige compilar o ORT com emscripten.
- **Trocar o espeak-ng (GPL) por um G2P pt-BR próprio em JS**, o que deixaria tudo com licença permissiva.
- Um **service worker** para funcionar offline e pré-carregar o modelo.
