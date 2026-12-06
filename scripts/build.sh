#!/usr/bin/env bash
# Baixa e prepara tudo o que vai em public/: modelo int8, onnxruntime-web e fonemizador enxuto.
# Requer: curl, python3, uv. Rode da raiz do projeto: bash scripts/build.sh
set -euo pipefail
cd "$(dirname "$0")/.."

ORT_VER=1.31.1
PIPER_WASM=https://cdn.jsdelivr.net/npm/@diffusionstudio/piper-wasm@1.0.0/build
HF=https://huggingface.co/rhasspy/piper-voices/resolve/main/pt/pt_BR/cadu/medium
TMP=build/tmp
mkdir -p public/models public/vendor/ort public/vendor/piper "$TMP"

baixar() { [ -s "$2" ] || { echo "↓ $(basename "$2")"; curl -fsSL -o "$2.part" "$1" && mv "$2.part" "$2"; }; }

# 1. modelo
baixar "$HF/pt_BR-cadu-medium.onnx"      "$TMP/cadu-fp32.onnx"   # só para quantizar; não vai para public/
baixar "$HF/pt_BR-cadu-medium.onnx.json" public/models/cadu.json
baixar "$HF/MODEL_CARD"                  public/models/MODEL_CARD
[ -s public/models/cadu-int8.onnx ] || \
  uv run -q --with onnx --with onnxruntime python scripts/quantizar.py "$TMP/cadu-fp32.onnx" public/models/cadu-int8.onnx

# 2. onnxruntime-web: backend WASM (padrão) + bundle WebGPU (só baixado no navegador se pedido)
for f in ort.wasm.min.mjs ort-wasm-simd-threaded.mjs ort-wasm-simd-threaded.wasm \
         ort.webgpu.min.mjs ort-wasm-simd-threaded.asyncify.mjs ort-wasm-simd-threaded.asyncify.wasm; do
  baixar "https://cdn.jsdelivr.net/npm/onnxruntime-web@$ORT_VER/dist/$f" "public/vendor/ort/$f"
done

baixar "https://cdn.jsdelivr.net/npm/onnxruntime-web@$ORT_VER/dist/ort.wasm.min.js" "$TMP/ort.wasm.min.js"  # para dist/cadu.html

# 3. fonemizador (espeak-ng em WASM), reempacotado só com pt-BR
for f in piper_phonemize.js piper_phonemize.wasm piper_phonemize.data; do baixar "$PIPER_WASM/$f" "$TMP/$f"; done
cp "$TMP/piper_phonemize.wasm" public/vendor/piper/
python3 scripts/enxugar_espeak.py "$TMP"
cp "$TMP/piper_phonemize_ptbr.data" public/vendor/piper/
# versão ES module para o worker
{ cat "$TMP/piper_phonemize_ptbr.js"; echo; echo "export default createPiperPhonemize;"; } > public/vendor/piper/piper_phonemize_ptbr.mjs

echo; echo "pronto:"; du -h public/models/*.onnx public/vendor/*/* | sort -h
python3 scripts/build_arquivo.py
