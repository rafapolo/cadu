# cadu

Voz pt-BR (Piper, voz **cadu**) rodando 100% no navegador, sem servidor de TTS. Demo: <https://rafapolo.github.io/cadu/>

Link que já fala: [▶ "Olá meu povo, eu sou o Cadu e sei ler e falar português-brasileiro com esse sotaque maneiro."](https://rafapolo.github.io/cadu/?fala=Ol%C3%A1%20meu%20povo,%20eu%20sou%20o%20Cadu%20e%20sei%20ler%20e%20falar%20portugu%C3%AAs-brasileiro%20com%20esse%20sotaque%20maneiro.) Funcionam duas formas: `?fala=<texto>`, legível e fácil de escrever à mão, e `?b64=<base64url>`, que é a gerada pelo botão 🔗 Copiar link e não precisa escapar nenhum caractere. O texto preenche a caixa e começa a ser lido assim que o modelo carrega. Se o navegador bloquear o autoplay, o texto só fica na caixa, esperando o ▶ Ler.

## Por que cadu

Quem precisa de voz em português no navegador costuma ter três opções ruins:

- **Web Speech API (`speechSynthesis`)**: a voz muda de navegador para navegador e de sistema para sistema. Em muitos não existe voz pt-BR, em outros ela é robótica, e algumas só funcionam on-line, mandando o texto para a nuvem do fabricante.
- **TTS na nuvem** (Google, Azure, ElevenLabs…): soa bem, mas cobra por caractere, exige chave de API e backend, depende de rede e envia o texto do usuário para terceiros.
- **Servidor de TTS próprio**: dá controle total, mas aí é preciso manter GPU/CPU, fila e latência de rede.

O cadu resolve isso rodando um modelo neural de verdade **dentro da página**:

- **Mesma voz em qualquer navegador moderno**, no celular ou no desktop.
- **Privado**: o texto nunca sai do aparelho.
- **Grátis e sem backend**: basta hospedagem estática (até GitHub Pages). Não há conta, chave nem custo por uso.
- **Offline** depois da 1ª visita.
- **Rápido**: o primeiro som sai em ~0,2–0,3 s, e a geração roda a ~17–28× o tempo real num notebook.
- **Feito para pt-BR**: um normalizador lê "R$ 2,5 milhões", "14h30", "25/12", "2 maçãs", "50 m²" e "Dr." do jeito que um brasileiro falaria.

O nome vem da voz **cadu** do [Piper](https://github.com/rhasspy/piper), treinada com um dataset pt-BR aberto (CC0). Ela é uma das vozes brasileiras mais naturais com licença livre.

```js
import { falar } from "./cadu.js";
botao.onclick = () => falar("O Dr. Silva chegou às 14h30. Custa R$ 3,50!");
```

## No terminal (CLI)

Usa o mesmo modelo int8, o mesmo fonemizador e o mesmo normalizador do navegador. A inferência roda nativa, com `onnxruntime-node`. Precisa de Node 20+.

```bash
git clone https://github.com/rafapolo/cadu.git && cd cadu
npm install                                    # instala onnxruntime-node e o encoder MP3 (lamejs)
npm link                                       # opcional: deixa o comando `cadu` no PATH

cadu "O Dr. Silva chegou às 14h30. Custa R$ 3,50!"      # fala na hora (afplay, paplay, aplay ou ffplay)
cadu -v 1.3 "Falando um pouco mais rápido."              # velocidade de 0.7 a 1.5
cadu -o saida.mp3 "Grava em MP3 em vez de tocar."       # MP3 mono 22 kHz, 64 kbps
cadu -b 32 -o leve.mp3 "Arquivo menor."                 # bitrate em kbps
echo "Lê da entrada padrão." | cadu                      # sem texto: lê o stdin
cat capitulo.txt | cadu -o capitulo.mp3                 # um texto longo inteiro
cadu -p nomes.json "Texto com nomes do projeto."        # dicionário { "palavra": "como se lê" }
cadu --cru "Sem a finalização do áudio."                # volume e timbre como saem do modelo
```

Sem `npm link`, use `node bin/cadu.mjs …` ou `npm run falar -- "texto"`. Para gerar a frase de exemplo, o CLI leva ~0,9 s no M4, incluindo carregar o modelo.

## Rodar

```bash
bash scripts/build.sh                    # regenera dist/cadu.html; só baixa algo se faltar arquivo em public/
python3 scripts/servir.py                # http://localhost:8931
python3 scripts/servir.py --threads      # COOP/COEP pelo servidor (o service worker já faz isso sozinho)
uv run scripts/avaliar_voz.py            # um ASR brasileiro transcreve a voz e confere o WER (~2 min; baixa 0,67 GB na 1ª vez)
uv run scripts/varrer_texto.py texto.txt # acha num texto real as palavras que a voz fala mal
npm test                                 # normalizador, fonemas, pausas/rampas, links ?fala=/?b64= e o CLI de ponta a ponta (~6 s)
npm run navegador                        # a página e o dist/cadu.html falando em chromium e webkit (~15 s); --vivo confere o site publicado
npm run ouro                             # regrava as leituras de referência (tests/ouro) depois de mudar a pronúncia de propósito
```

O `npm ci` liga um gancho de `git push` que roda os testes e os navegadores antes de enviar (~15 s; `--no-verify` pula). O CI repete os dois antes de publicar. `tests/ouro` guarda como a voz lê as 3 mil palavras mais comuns do português, 3 mil dos textos do [rodado](https://rodado.xyz) e as frases que já deram problema: se uma regra nova mudar qualquer leitura, o teste mostra qual.

Todos os arquivos que o site usa (modelo int8, onnxruntime-web, fonemizador) estão versionados em `public/`, e o site não busca nada em CDN: tudo sai do próprio repositório/GitHub Pages. O `build.sh` só vai à rede (jsDelivr, Hugging Face) para recriar um arquivo que esteja faltando. Nesse caso precisa de `curl`, `python3`, para requantizar o modelo `uv` e, para recompilar o runtime reduzido ou o espeak-ng, `cmake` e `ninja` (~11 min no M4 para o runtime, com ~3 GB em `build/`).

## Sem servidor (duplo clique)

`python3 scripts/build_arquivo.py`, que o `build.sh` já roda no final, gera **`dist/cadu.html`**: um arquivo único de 38 MB que abre via `file://` e funciona offline. O modelo, o onnxruntime e o fonemizador vão embutidos em base64.

Comparado com a versão servida, há três diferenças. Ele roda na thread principal, porque `file://` bloqueia worker em módulo. Usa só 1 thread, ~8× tempo real, já que não há `crossOriginIsolated`. E não tem cache: tudo carrega da memória a cada abertura, em ~1,3 s.

| | `public/` com servidor estático | `dist/cadu.html` |
|---|---|---|
| Precisa de servidor | estático, qualquer um, sem backend de TTS | não |
| Download | ~16,4 MB (gzip), cacheado | 38 MB, um arquivo |
| Worker / threads | sim / até 4 (COOP/COEP via service worker) | não / 1 |
| 1º som (M4) | 0,2–0,3 s | ~0,5 s |

## API

```js
import { Cadu, falar, normalizar, dividirFrases } from "./cadu.js";

const voz = new Cadu({
  aoProgresso: p => console.log(p.etapa, p.n, p.total),
  pronuncia: { "Xuxa Lab": "xúxa léb" }, // nomes e termos do projeto: como se leem (opcional)
});
await voz.pronto;                     // { segundos, sr, threads }
const r = await voz.falar(texto, {
  velocidade: 1.1,                    // 0.7–1.5
  aoFrase: (i, frase) => {},          // chamada quando a frase i começa a tocar
});                                   // { primeiroSom, tempoReal, frases, interrompido }
voz.velocidade = 1.3;                 // muda na hora, inclusive no meio da leitura (retoma a frase atual)
voz.pausar(); voz.continuar(); voz.parar(); voz.estado; // "parado" | "falando" | "pausado"
```

- `falar()` precisa ser chamada a partir de um clique na primeira vez, porque o navegador só libera o áudio depois de um gesto do usuário.
- A fonemização e a inferência rodam num Web Worker (`cadu-worker.js`), então a página não trava.
- O texto é lido frase por frase. O worker gera no máximo 2 frases à frente da que está tocando: mudar a velocidade ou interromper não desperdiça processamento.
- O modelo fica no Cache API depois do 1º download. Se trocar algum arquivo de `public/models` ou `public/vendor`, suba a constante `CACHE` em `cadu-worker.js`, senão o navegador continua usando a cópia antiga.
- A demo registra `sw.js`, um service worker que adiciona COOP/COEP (→ `crossOriginIsolated` → até 4 threads, mesmo no GitHub Pages) e guarda tudo para funcionar offline. Na 1ª visita a página recarrega uma vez para passar a ser controlada por ele.

## O que foi otimizado

| | antes (página do Desktop) | agora |
|---|---|---|
| Modelo | fp32, 63 MB | **int8 + fp16, 18,8 MB** (gzip 13,2 MB) |
| Fonemizador espeak-ng | 18,7 MB (≈100 línguas), versão errada para a voz | **1,5 MB** num arquivo só, **fonemas iguais aos do treino** |
| onnxruntime-web | 1.18, CDN | **1.31.1 compilado só com os 56 operadores do modelo** (8,2 MB, gzip 2,4 MB) |
| **Download total (gzip)** | ~80 MB | **~16,4 MB** (28,6 MB descomprimido) |
| Thread principal | inferência travava a UI | Web Worker |
| Fonemizador | baixado e recompilado por frase | uma instância só, criada no carregamento |
| 1º som (M4, 1 thread) | 0,59 s | 0,39–0,49 s |
| 1º som (M4, 4 threads) | — | **0,15–0,21 s**, 23–28× tempo real |
| Texto | cru | normalizado: dinheiro, horas, datas, gênero dos números, unidades, telefones, abreviações |

### Fonemas iguais aos do treino

A voz só conhece os símbolos que viu no treino. Ela foi treinada com o espeak-ng que o Piper atual usa, mas até dezembro de 2026 o site usava um mais antigo, que emite `æ` e `y` (nenhum dos dois existe no treino), escreve as nasais com `ŋ` em vez do til e não junta os ditongos. Resultado: "cozinha" soava "cozinhe".

O `scripts/espeak_wasm.sh` compila para WASM o commit exato do espeak-ng que o [piper1-gpl](https://github.com/OHF-Voice/piper1-gpl) fixa, com o dicionário pt (mais en, fr e it, que ele usa em palavras estrangeiras) dentro do próprio `.wasm`. O `scripts/conferir_fonemas.mjs` fonemiza as 1.150 frases do dataset da voz e compara com a contagem que o treino gravou em `cadu.json`: **84.623 fonemas, diferença zero**. Se trocar o modelo, rode-o de novo.

Para medir o efeito, o `scripts/avaliar_voz.py` faz o cadu falar frases que não estão no treino, 3 vezes cada, e um ASR ajustado para pt-BR ([Parakeet TAGARELA](https://huggingface.co/alefiury/parakeet-tdt-0.6b-v3-ptBR-TAGARELA-onnx)) transcreve:

| WER | fonemizador e normalizador antigos | atuais |
|---|---|---|
| 20 frases de texto comum | 8,8% | **2,1%** |
| 16 frases com números, datas, dinheiro e siglas | 15,1% | **1,8%** |

Em 97 frases do próprio dataset, só a troca do fonemizador levou o WER de 6,5% para 3,2%; as gravações do locutor dão 2,7%. O WER mede se a fala é compreensível, não se é natural, e as frases com números foram escolhidas a partir de erros conhecidos.

### Sons que a voz não aprendeu

O dataset da voz não tem nenhuma palavra com "ói", e quase nada dos sons do inglês. O modelo aceita esses símbolos, mas os fala de qualquer jeito: "Isso dói" soava "isso dou". Para achar casos assim, o cadu falou ~11 mil palavras (as 10 mil mais usadas, que são ~95% do uso, mais municípios, nomes e siglas) e o ASR transcreveu. O `trocarSons`, em `fonemas.js`, troca cada símbolo por sons que a voz conhece:

| | acertos do ASR antes | depois |
|---|---|---|
| "ói" (Niterói, dói, lençóis), rock, Harry, trailer | 16 de 54 | **49 de 54** |
| "ai" em 22 palavras novas (raiva, Cairo, naipe) | 83 de 110 | **100 de 110** |

O "r" de fim de sílaba ("porta", "falar com") é o carioca, o mesmo de "rato". Dentro da palavra o símbolo vai dobrado, porque com um só a voz o engole e "cargo" soava "cago". Entre vogais, antes de vogal ("falar alto") e antes de pausa ("por favor.") continua o leve. Em 50 palavras com "r" antes de consoante, 3 vezes cada:

| "r" | acertos do ASR |
|---|---|
| leve, como sai do espeak | 125 de 150 |
| carioca simples | 105 de 150 |
| **carioca dobrado (atual)** | **138 de 150** |

O que é questão de escrita, e não de som, fica no `pronuncia.js`, que reescreve a palavra antes do espeak: substantivo × verbo sem artigo ("com molho", "conserto de celular"), "para a" sem atropelar, líquido, distinguir, estrangeirismos, nomes ingleses, abreviações de conversa (vc, tb, pq, blz) e siglas de dados públicos, que o espeak embaralhava ("MCMV" saía "2905"; "IGP-M", "i gê pê mil"; "UFs", "u efe esse").

A voz fala 7% mais rápido que o padrão do modelo (`length_scale` 0,93 no `cadu.json`, reaplicado pelo `build.sh`), por preferência de ouvido.

As frases do grupo "palavras" de `frases_avaliacao.json` guardam esses casos no `avaliar_voz.py`.

O L depois de consoante também sumia: "placar" soava "pacar" e "fluminense", "fuminense". Um espaço antes do L resolve (24 de 24 leituras no ASR, contra 20 com um só) e o deixa claro e curto, como no Rio. Dobrado, o ASR também acerta tudo, mas de ouvido soa a Portugal, assim como o L escuro. O R só é dobrado depois de D ou C e logo após a sílaba forte ("pedra" soava "peda"; "Acre", "aqui"): 30 de 33 leituras, contra 25. Nos outros casos ("crédito", "ladrão") não ajuda. "Quinhentos" soava "bem" ou "duzentos" e é dito "quinientos": 15 de 15, contra 2.

### Palavra solta

A voz treinou com frases inteiras, e sozinha uma palavra saía torta: "Três." soava "teso" e "Seis.", "fez". Falas de até 2 palavras são geradas depois de um apoio ("Então eu falei:"), que o `tirarApoio`, em `audio.js`, corta na pausa dos dois-pontos. Em 712 frases do dia a dia, mais da metade delas de uma ou duas palavras, as leituras certas no ASR foram de 500 para 654; esses números incluem os acertos de L, R e "quinhentos". O grupo "soltas" do `avaliar_voz.py` guarda esses casos.

Ainda saem mal: "metropolitanos" e "napolitanos" (perdem uma sílaba), "Cem." e "Mil." sozinhos, "rã" e "Ivã".

### Som de locução

O áudio cru do modelo sai baixo e abafado. O `masterizar`, em `audio.js`, faz a finalização que uma locução gravada teria: tira o ronco abaixo de 70 Hz, reduz 250 Hz, abre 3,5 kHz e os agudos, comprime de leve e limita em −1,5 dBFS. São 8 ms para 10 s de fala, em JavaScript puro, igual no site, no CLI e no `dist/cadu.html`.

| | cru | finalizado |
|---|---|---|
| volume | −23,3 LUFS | **−16,7 LUFS** (podcast: −16) |
| 3–6 kHz em relação a 200–1000 Hz | −22,9 dB | −17,2 dB |

As pausas entre frases também variam: mais curtas depois de frase curta, mais longas depois de frase longa e antes de virada de assunto ("Mas", "Além disso"). Frases com números grandes e siglas saem até 5% mais lentas.

### O que foi testado e não melhora a voz

Em 36 frases fora do treino, 2 vezes cada, com a nota de naturalidade do CAL-MOS (1 a 5; ela não percebe erro de pronúncia, mas percebe ruído):

| | nota | diferença para o atual (IC 95%) |
|---|---|---|
| atual (`noise_scale` 0,5, `noise_w` 0,333) | 4,49 | |
| modelo original fp32, 60 MB | 4,49 | +0,01 ± 0,02 |
| menos variação (0,35 / 0,2) | 4,50 | +0,02 ± 0,02 |
| padrão do Piper (0,667 / 0,8) | 4,44 | −0,05 ± 0,02 |
| mais variação (0,8 / 0,8) | 4,43 | −0,06 ± 0,02 |

Mais ruído também não deixa a fala mais melódica. O volume já é uniforme entre frases (desvio de 0,7 dB), então não há normalização.

### Quantização

Usei `scripts/quantizar.py`: int8 dinâmico, por canal, **só no encoder de texto (`enc_p`) e no `flow`**. O vocoder (`dec`) e o preditor de duração (`dp`) ficam fora do int8: os pesos deles são guardados em fp16, com um `Cast` para fp32 no grafo, então a conta continua em fp32 e só o arquivo encolhe.

| variante | tamanho | distância ao fp32 (mel + DTW) |
|---|---|---|
| variação natural (fp32 vs fp32 com ruído) | 63 MB | 0,144 (referência) |
| int8 em tudo | 19 MB | 0,232 (1,6× a variação natural) |
| int8 só em enc_p + flow, resto fp32 | 23,3 MB | 0,083 (0,57×) |
| **int8 só em enc_p + flow, resto guardado em fp16** | **18,8 MB** | **0,080 (0,55×)** |

Os pesos em fp16 ainda têm os 4 bits finais arredondados: o arquivo não muda de tamanho, mas o gzip cai de 14,1 para 13,2 MB, com a mesma distância ao fp32.

O que mais pesa é deixar o **vocoder** fora do int8. Tirar só o preditor de duração da quantização quase não muda nada (1,57×). Guardar dec e dp em fp16 tira 4,5 MB (4,2 MB com gzip) sem mudar a distância. Em todas as variantes int8, a duração da fala varia um pouco. Para reproduzir: `uv run --with onnx --with onnxruntime --with piper-tts --with soundfile python scripts/testar_quantizacao.py`, que grava os `.wav` em `build/quant/`. No navegador, o int8 tem a mesma velocidade do fp32 (8,5× contra 8,2× com 1 thread); o ganho é no download. Só a variante do build é publicada; o fp32 fica em `build/tmp/`, usado apenas para quantizar.

### Runtime reduzido

O `.wasm` oficial do onnxruntime-web traz os kernels de todos os operadores do ONNX (14,8 MB, gzip 3,8 MB). O `scripts/ort_reduzido.sh` compila o 1.31.1 com emscripten só com os operadores que o modelo usa: 53 do ONNX e 3 fundidos pelo otimizador (FusedConv, FusedMatMul, Gelu), listados em `scripts/ort_ops.config`. Também ficam de fora os operadores de ML clássico e de geração. Resultado: **8,2 MB (gzip 2,4 MB)**, 1,4 MB a menos pela rede, com o mesmo SIMD e as mesmas threads. O áudio é idêntico amostra a amostra e, com 1 thread, a velocidade é a mesma (~400 ms para a frase de teste nos dois): `node scripts/comparar_ort.mjs <dir-do-oficial> public/vendor/ort-cadu` gera a mesma frase sem ruído com os dois e compara. No navegador com 4 threads, numa medida, deu 0,25 s até o 1º som e 21× tempo real. O `ort.wasm.min.mjs` continua sendo o do npm, da mesma versão. Se o modelo mudar, refaça a config com `tools/python/create_reduced_build_config.py` sobre o modelo original e o otimizado (`optimizedModelFilePath`, níveis `extended` e `all`), senão a sessão falha com "Could not find an implementation".

### Threads

O WASM só usa várias threads se a página estiver em `crossOriginIsolated`, o que exige os headers COOP/COEP. O `sw.js` adiciona esses headers às respostas, então funciona em qualquer hospedagem estática. Sem ele, roda com 1 thread, que já é ~8× tempo real. Atenção: o `COEP: require-corp` exige que os recursos de outras origens também mandem CORP/CORS.

## Estrutura

```
public/
  cadu.js            API (classe Cadu + falar)
  cadu-worker.js     worker: espeak-ng WASM + onnxruntime-web
  sw.js              service worker: COOP/COEP (multithread) + cache offline
  fonemas.js         texto → fonemas → ids, igual ao Piper do treino
  pronuncia.js       acertos do que o espeak lê errado ("a sede da empresa", "meta", "iPhone") e fim de frase
  normalizar.js      normalização pt-BR + divisão em frases (função pura)
  audio.js           frase → som pronto: apoio da palavra solta, finalização, pausa conforme a pontuação e o fim de parágrafo + rampa de 8 ms nas bordas (sem estalos)
  index.html         demo
  manifest.webmanifest, icon-*.png, sitemap.xml   instalável como app + descoberta por buscadores
  models/            cadu-int8.onnx, cadu.json, MODEL_CARD                    (gerados pelo build)
  vendor/ort-cadu/   onnxruntime-web 1.31.1 (WASM) só com os ops do modelo     (gerado)
  vendor/espeak/     espeak-ng em WASM, com o dicionário pt-BR embutido        (gerado)
scripts/
  build.sh           prepara tudo
  quantizar.py       int8 em enc_p + flow, resto guardado em fp16
  espeak_wasm.sh     compila o espeak-ng do treino da voz para WASM (ponte em espeak_ponte.c)
  conferir_fonemas.mjs  confere que o fonemizador gera os fonemas do treino; --texto mostra a IPA (diagnóstico)
  avaliar_voz.py     teste de regressão da voz com ASR, sobre frases_avaliacao.json
  testar_quantizacao.py  comparação fp32 × variantes int8/fp16 (diagnóstico)
  ort_reduzido.sh    compila o onnxruntime-web só com os operadores de ort_ops.config
  comparar_ort.mjs   confere que dois builds do ORT geram o mesmo áudio (diagnóstico)
  servir.py          servidor estático com MIME certo e --threads
bin/cadu.mjs         CLI (fala ou grava MP3)
tests/               normalizar, pronuncia, fonemas, audio (+ links ?fala=/?b64=), cli
.github/workflows/pages.yml  testa e publica public/ no GitHub Pages (só quando o site/código muda)
```

## Licenças

- **Voz cadu**: dataset CC0 ([MODEL_CARD](public/models/MODEL_CARD)). O modelo vem de [rhasspy/piper-voices](https://huggingface.co/rhasspy/piper-voices/tree/main/pt/pt_BR/cadu/medium).
- **espeak-ng**: **GPL-3.0**. Distribuir o `.wasm` num site conta como distribuição, então o código-fonte dessa parte precisa estar disponível: é o [espeak-ng](https://github.com/espeak-ng/espeak-ng) no commit fixado em `scripts/espeak_wasm.sh`, mais `scripts/espeak_ponte.c`.
- **onnxruntime-web**: MIT.

## Próximos passos possíveis

- **`--minimal_build` do onnxruntime**, com o modelo convertido para o formato `.ort`. Tiraria o parser de ONNX e os otimizadores do runtime, à custa de mudar o formato do modelo publicado.
- ~~**Brotli/zstd**~~: não compensa. O GitHub Pages só serve gzip, mesmo quando o navegador aceita `br`/`zstd`. Com brotli -11, o modelo cairia só de 14,1 para ~13,3 MB. Para isso, seria preciso publicar os arquivos já comprimidos e descomprimir em JS, com um decodificador próprio, travando a CPU no carregamento.
- **Trocar o espeak-ng (GPL) por um G2P pt-BR próprio em JS**, o que deixaria tudo com licença permissiva. Ele teria de imitar o espeak-ng fonema a fonema, senão a voz volta a receber símbolos que não conhece.
- **Ajustar a voz (fine-tune)**: só se ainda sobrar um defeito que o treino resolva. O dataset CC0 do locutor (~1,7 h) já foi todo usado, e o TAGARELA não serve para esta voz: áudio de 16 kHz, milhares de locutores e licença não comercial.
