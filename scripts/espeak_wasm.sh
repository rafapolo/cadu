#!/usr/bin/env bash
# Compila o espeak-ng para WASM, só com pt-BR embutido, em public/vendor/espeak/.
# O commit tem de gerar os mesmos fonemas do treino da voz: é o que o piper1-gpl fixa no CMakeLists.txt dele.
# Com outro espeak a voz recebe fonemas que nunca ouviu (confira com scripts/conferir_fonemas.mjs).
# Precisa de git, cmake, ninja e python3; o emsdk é instalado dentro de build/. Leva ~3 min e ~2 GB.
set -euo pipefail
cd "$(dirname "$0")/.."
COMMIT=724808c5a83f9ef95fdd0db886ba7ba537ff224a   # piper1-gpl v1.9.2
EMSDK_VER=7.0.5
SRC=$PWD/build/espeak-src; NAT=$PWD/build/espeak-nativo; WEB=$PWD/build/espeak-wasm; DADOS=$PWD/build/espeak-dados
SAIDA=public/vendor/espeak
OPCOES=(-G Ninja -DCMAKE_BUILD_TYPE=Release -DBUILD_SHARED_LIBS=OFF -DUSE_ASYNC=OFF -DUSE_MBROLA=OFF
  -DUSE_LIBSONIC=OFF -DUSE_LIBPCAUDIO=OFF -DUSE_KLATT=OFF -DUSE_SPEECHPLAYER=OFF)
UCD="-I$SRC/src/ucd-tools/src/include"   # senão pode achar outro ucd/ucd.h instalado no sistema

if [ ! -d "$SRC" ]; then
  git init -q "$SRC" && git -C "$SRC" fetch -q --depth 1 https://github.com/espeak-ng/espeak-ng.git "$COMMIT"
  git -C "$SRC" checkout -q FETCH_HEAD
fi
[ -d build/emsdk ] || git clone -q --depth 1 https://github.com/emscripten-core/emsdk.git build/emsdk
build/emsdk/emsdk install "$EMSDK_VER" >/dev/null && build/emsdk/emsdk activate "$EMSDK_VER" >/dev/null 2>&1
EMBIN=$PWD/build/emsdk/upstream/emscripten

# 1. dicionário e tabelas de fonemas: gerados pelo espeak-ng nativo, do mesmo commit
cmake -S "$SRC" -B "$NAT" "${OPCOES[@]}" -DCMAKE_C_FLAGS="$UCD" >/dev/null
cmake --build "$NAT" --target data
rm -rf "$DADOS"; mkdir -p "$DADOS/lang/roa" "$DADOS/lang/gmw"
# en, fr e it: o dicionário pt manda ler certas palavras estrangeiras ("show", "mouse") com as regras dessas línguas
for f in phondata phonindex phontab intonations pt_dict en_dict fr_dict it_dict lang/roa/{pt,pt-BR,fr,it} lang/gmw/{en,en-US}; do
  cp "$NAT/espeak-ng-data/$f" "$DADOS/$f"
done

# 2. biblioteca em WASM + ponte. O -include evita que o wchar.h do emscripten (que declara isw*) entre
#    depois das macros isw* → ucd_* do espeak-ng e dê conflito de tipos.
"$EMBIN/emcmake" cmake -S "$SRC" -B "$WEB" "${OPCOES[@]}" -DCMAKE_C_FLAGS="-Oz $UCD -include wchar.h" >/dev/null
cmake --build "$WEB" --target espeak-ng
mkdir -p "$SAIDA"
"$EMBIN/emcc" -Oz scripts/espeak_ponte.c -I"$SRC/src/include" $(find "$WEB" -name '*.a') -o "$SAIDA/espeak.js" \
  --embed-file "$DADOS@/espeak-ng-data" \
  -sMODULARIZE -sEXPORT_NAME=criarEspeak -sENVIRONMENT=web,worker -sALLOW_MEMORY_GROWTH -sFILESYSTEM=1 \
  -sEXPORTED_RUNTIME_METHODS=ccall -sINCOMING_MODULE_JS_API=instantiateWasm,printErr
# a cola é um script clássico (dist/cadu.html usa assim); para o worker e o CLI, vira ES module
{ cat "$SAIDA/espeak.js"; echo; echo "export default criarEspeak;"; } > "$SAIDA/espeak.mjs"
rm "$SAIDA/espeak.js"
ls -l "$SAIDA"
