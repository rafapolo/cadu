#!/usr/bin/env bash
# Compila o onnxruntime-web (WASM, SIMD + threads) só com os operadores do modelo cadu
# (scripts/ort_ops.config) e copia o .wasm e a cola .mjs para public/vendor/ort-cadu/.
# Precisa de git, cmake, ninja e python3; o emsdk vem como submódulo do onnxruntime.
# Leva ~20–40 min e ~3 GB em build/. Para refazer a config: create_reduced_build_config.py.
set -euo pipefail
cd "$(dirname "$0")/.."
ORT_VER=1.31.1
SRC=build/ort-src
OUT=build/ort-wasm

[ -d "$SRC" ] || git clone --depth 1 --branch "v$ORT_VER" --recurse-submodules --shallow-submodules \
  https://github.com/microsoft/onnxruntime "$SRC"
# o package.json do cadu tem "type": "module" e faria o wasm_post_build.js (CommonJS) do ORT falhar
echo '{ "type": "commonjs" }' > "$SRC/package.json"

python3 "$SRC/tools/ci_build/build.py" \
  --build_dir "$PWD/$OUT" --config Release --parallel --skip_tests --skip_submodule_sync \
  --build_wasm --enable_wasm_simd --enable_wasm_threads --enable_wasm_api_exception_catching \
  --disable_rtti --disable_ml_ops --disable_generation_ops \
  --disable_types string float4 float8 optional sparsetensor \
  --include_ops_by_config "$PWD/scripts/ort_ops.config"

for f in ort-wasm-simd-threaded.wasm ort-wasm-simd-threaded.mjs; do
  cp "$OUT/Release/$f" "public/vendor/ort-cadu/$f"
done
ls -l public/vendor/ort-cadu/
