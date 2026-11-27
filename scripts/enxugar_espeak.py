"""Reempacota o piper_phonemize.data (espeak-ng-data de ~100 línguas, 17 MB) só com o necessário para pt-BR.

Lê public/vendor/piper/piper_phonemize.{js,data} e escreve piper_phonemize_ptbr.{js,data} ao lado.
"""
import json, re, sys
from pathlib import Path

D = Path(sys.argv[1] if len(sys.argv) > 1 else "public/vendor/piper")
MANTER = re.compile(r"^/espeak-ng-data/(phondata|phondata-manifest|phonindex|phontab|intonations|pt_dict|lang/roa/pt|lang/roa/pt-BR)$")

js = (D / "piper_phonemize.js").read_text()
data = (D / "piper_phonemize.data").read_bytes()

i = js.find('{"files"', js.find("loadPackage("))
prof = 0
for k in range(i, len(js)):
    prof += {"{": 1, "}": -1}.get(js[k], 0)
    if prof == 0: break
meta = json.loads(js[i:k + 1])

novo, arquivos = bytearray(), []
for f in meta["files"]:
    if MANTER.match(f["filename"]):
        ini = len(novo); novo += data[f["start"]:f["end"]]
        arquivos.append({**f, "start": ini, "end": len(novo)})
faltando = {"phondata", "phonindex", "phontab", "intonations", "pt_dict", "lang/roa/pt-BR"} - {a["filename"].split("espeak-ng-data/")[1] for a in arquivos}
assert not faltando, f"faltando no pacote original: {faltando}"

novo_js = js[:i] + json.dumps({"files": arquivos, "remote_package_size": len(novo)}, separators=(",", ":")) + js[k + 1:]
novo_js = novo_js.replace('"piper_phonemize.data"', '"piper_phonemize_ptbr.data"')
(D / "piper_phonemize_ptbr.js").write_text(novo_js)
(D / "piper_phonemize_ptbr.data").write_bytes(novo)
print(f"{len(meta['files'])} → {len(arquivos)} arquivos; {len(data)/1e6:.1f} MB → {len(novo)/1e6:.2f} MB")
