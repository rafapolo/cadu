# /// script
# requires-python = ">=3.10"
# dependencies = ["onnx-asr[cpu,hub]", "jiwer", "num2words"]
# ///
"""Acha num texto real as palavras que a voz fala mal: o cadu lê cada frase 3 vezes e um ASR brasileiro transcreve.

    uv run scripts/varrer_texto.py artigo.txt
    pbpaste | uv run scripts/varrer_texto.py            # lê da entrada padrão
    uv run scripts/varrer_texto.py texto.txt -p nomes.json   # com o dicionário do projeto (ver README)

Lista só as palavras erradas nas 3 leituras; errar uma vez é sorteio da síntese ou do ASR. O ASR também erra
grafia de nomes próprios: ouça a palavra antes de mexer. Conserto geral vai em public/pronuncia.js; nome ou termo
de um projeto só, no dicionário dele. Precisa de node e ffmpeg, e baixa 0,67 GB na 1ª vez.
"""
import argparse, sys, tempfile
from collections import defaultdict
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import jiwer

from ouvido import canonico, carregar_asr, dividir, falar

ap = argparse.ArgumentParser()
ap.add_argument("arquivo", nargs="?", type=Path)
ap.add_argument("-p", "--pronuncia", type=Path, help='JSON com { "palavra": "como se lê" }')
ap.add_argument("--leituras", type=int, default=3)
op = ap.parse_args()

frases = list(dict.fromkeys(dividir(op.arquivo.read_text() if op.arquivo else sys.stdin.read())))
extra = ["-p", str(op.pronuncia.resolve())] if op.pronuncia else []
asr = carregar_asr()
with tempfile.TemporaryDirectory() as tmp, ThreadPoolExecutor(3) as ex:
    tarefas = [(i, k) for i in range(len(frases)) for k in range(op.leituras)]
    wavs = list(ex.map(lambda t: falar(frases[t[0]], f"{tmp}/{t[0]}_{t[1]}", extra=extra), tarefas))
    ouvido = canonico([asr.recognize(w) for w in wavs])
esperado = canonico(frases)

# por palavra do texto (e posição), o que o ASR ouviu no lugar dela em cada leitura
erros = defaultdict(list)
for (i, _), h in zip(tarefas, ouvido):
    r = jiwer.process_words(esperado[i], h or "-")
    for t in r.alignments[0]:
        if t.type in ("substitute", "delete"):
            trecho = " ".join(r.hypotheses[0][t.hyp_start_idx:t.hyp_end_idx]) or "(nada)"
            for j in range(t.ref_start_idx, t.ref_end_idx):
                erros[(i, j)].append(trecho)

vistas = {}
for (i, j), h in erros.items():
    if len(h) == op.leituras:
        vistas.setdefault(esperado[i].split()[j], (h, frases[i]))
print(f"{len(frases)} frases, {sum(len(e.split()) for e in esperado)} palavras, {len(vistas)} erradas em todas as leituras")
for palavra, (h, frase) in sorted(vistas.items()):
    print(f"  {palavra:18} ouviu {' | '.join(dict.fromkeys(h))}\n{'':21}em: {frase.strip()[:110]}")
