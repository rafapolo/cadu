#!/usr/bin/env bash
# Prepara tudo o que vai em public/: modelo int8, onnxruntime-web e fonemizador enxuto, e gera dist/cadu.html.
# Os resultados ficam versionados no repositório: num clone, este script não baixa nada. Cada etapa só
# vai à rede (jsDelivr, Hugging Face) se o arquivo final dela estiver faltando.
# Requer: curl, python3 e, para requantizar, uv. Rode da raiz do projeto: bash scripts/build.sh
set -euo pipefail
cd "$(dirname "$0")/.."

ORT_VER=1.31.1
HF=https://huggingface.co/rhasspy/piper-voices/resolve/main/pt/pt_BR/cadu/medium
TMP=build/tmp
mkdir -p public/models public/vendor/ort-cadu public/vendor/espeak scripts/vendor "$TMP"

baixar() { [ -s "$2" ] || { echo "↓ $(basename "$2")"; curl -fsSL -o "$2.part" "$1" && mv "$2.part" "$2"; }; }

# 1. modelo: o fp32 (63 MB) só é baixado para quantizar, e só se o int8 não existir
baixar "$HF/pt_BR-cadu-medium.onnx.json" public/models/cadu.json
# ritmo escolhido de ouvido: 7% mais rápido que o padrão do Piper (1.0)
python3 - <<'PY'
import pathlib, re
p = pathlib.Path("public/models/cadu.json")
p.write_text(re.sub(r'"length_scale": [\d.]+', '"length_scale": 0.93', p.read_text()))
PY
baixar "$HF/MODEL_CARD"                  public/models/MODEL_CARD
if [ ! -s public/models/cadu-int8.onnx ]; then
  baixar "$HF/pt_BR-cadu-medium.onnx" "$TMP/cadu-fp32.onnx"
  uv run -q --with onnx --with onnxruntime python scripts/quantizar.py "$TMP/cadu-fp32.onnx" public/models/cadu-int8.onnx
fi

# 2. onnxruntime-web (só o backend WASM); a versão UMD vai embutida em dist/cadu.html.
#    O .wasm e a sua cola .mjs não vêm do npm: são compilados só com os operadores do modelo
#    (scripts/ort_reduzido.sh, ~20–40 min), 8,2 MB em vez de 14,8 MB.
baixar "https://cdn.jsdelivr.net/npm/onnxruntime-web@$ORT_VER/dist/ort.wasm.min.mjs" public/vendor/ort-cadu/ort.wasm.min.mjs
if [ ! -s public/vendor/ort-cadu/ort-wasm-simd-threaded.wasm ] || [ ! -s public/vendor/ort-cadu/ort-wasm-simd-threaded.mjs ]; then
  bash scripts/ort_reduzido.sh
fi
baixar "https://cdn.jsdelivr.net/npm/onnxruntime-web@$ORT_VER/dist/ort.wasm.min.js" scripts/vendor/ort.wasm.min.js

# 3. fonemizador: espeak-ng do mesmo commit do treino da voz, em WASM e só com pt-BR
if [ ! -s public/vendor/espeak/espeak.wasm ] || [ ! -s public/vendor/espeak/espeak.mjs ]; then bash scripts/espeak_wasm.sh; fi

echo; echo "pronto:"; du -h public/models/*.onnx public/vendor/*/* | sort -h
python3 scripts/build_arquivo.py
