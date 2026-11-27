"""Gera dist/cadu.html: um único arquivo que funciona com duplo clique (file://), offline.

Embute em base64 o modelo int8, o WASM do onnxruntime e o fonemizador. Roda na thread
principal (file:// bloqueia worker em módulo e não tem crossOriginIsolated → 1 thread).
Rode depois de scripts/build.sh:  python3 scripts/build_arquivo.py
"""
import base64, json, re
from pathlib import Path

R = Path(__file__).resolve().parent.parent
b64 = lambda p: base64.b64encode((R / p).read_bytes()).decode()
seguro = lambda s: s.replace("</script", "<\\/script")

normalizar = (R / "public/normalizar.js").read_text()
normalizar = re.sub(r"^export ", "", normalizar, flags=re.M)

dados = {
    "cfg": json.loads((R / "public/models/cadu.json").read_text()),
    "modelo": b64("public/models/cadu-int8.onnx"),
    "ortWasm": b64("public/vendor/ort/ort-wasm-simd-threaded.wasm"),
    "ortGlue": (R / "public/vendor/ort/ort-wasm-simd-threaded.mjs").read_text(),
    "fonWasm": b64("public/vendor/piper/piper_phonemize.wasm"),
    "fonData": b64("public/vendor/piper/piper_phonemize_ptbr.data"),
}

html = (R / "scripts/arquivo_template.html").read_text()
for marca, conteudo in {
    "/*FONEMIZADOR*/": (R / "build/tmp/piper_phonemize_ptbr.js").read_text(),
    "/*ORT*/": (R / "build/tmp/ort.wasm.min.js").read_text(),
    "/*DADOS*/": json.dumps(dados, ensure_ascii=False),
    "/*NORMALIZAR*/": normalizar,
}.items():
    assert marca in html, marca
    html = html.replace(marca, seguro(conteudo), 1)

saida = R / "dist/cadu.html"
saida.parent.mkdir(exist_ok=True)
saida.write_text(html)
print(f"{saida}: {saida.stat().st_size / 1e6:.1f} MB")
