# /// script
# requires-python = ">=3.10"
# dependencies = ["onnx-asr[cpu,hub]", "jiwer", "num2words"]
# ///
"""Teste de regressão da voz: o cadu fala, um ASR brasileiro transcreve, e comparamos com o que era para ser dito.

    uv run scripts/avaliar_voz.py                         # este código, contra os limites de WER abaixo
    uv run scripts/avaliar_voz.py --cli ../outro/bin/cadu.mjs   # outra versão (ex.: um git worktree), para comparar

O ASR é o Parakeet TDT 0.6B v3 ajustado para pt-BR no TAGARELA, em int8 (CC-BY-4.0, ~0,67 GB no cache do
Hugging Face na 1ª vez). Precisa de node e ffmpeg. Roda à mão, e não no CI, por causa do download.

O WER mede se a fala é compreensível, não se é natural, e tem um piso próprio do ASR: rode antes e depois de
mudar fonemizador, modelo ou normalizador e compare. A síntese sorteia ruído, por isso cada frase é falada 3 vezes.
"""
import argparse, json, sys, tempfile
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import jiwer

from ouvido import canonico, carregar_asr, falar, forma

R = Path(__file__).resolve().parent.parent
LIMITE = {"texto": 0.05, "numeros": 0.06, "palavras": 0.08, "soltas": 0.12}  # folga sobre o medido no README
ap = argparse.ArgumentParser()
ap.add_argument("--cli", type=Path, default=R / "bin/cadu.mjs")
ap.add_argument("--sorteios", type=int, default=3)
ap.add_argument("-v", action="store_true", help="mostra todas as frases em que houve erro")
op = ap.parse_args()

grupos = {g: v for g, v in json.loads((R / "scripts/frases_avaliacao.json").read_text()).items() if g != "_"}

asr = carregar_asr()
ruim = False
with tempfile.TemporaryDirectory() as tmp:
    def fala_tarefa(tarefa):
        g, i, k, texto = tarefa
        return falar(texto, f"{tmp}/{g}{i}_{k}", op.cli)

    for g, frases in grupos.items():
        tarefas = [(g, i, k, f["t"]) for i, f in enumerate(frases) for k in range(op.sorteios)]
        with ThreadPoolExecutor(3) as ex:
            wavs = list(ex.map(fala_tarefa, tarefas))
        bruto = [asr.recognize(w) for w in wavs]
        hip = canonico(bruto)
        ref = [forma(frases[i].get("fala", frases[i]["t"])) for _, i, _, _ in tarefas]
        wer = jiwer.wer(ref, hip)
        certas = sum(a == b for a, b in zip(ref, hip))
        passou = wer <= LIMITE[g]
        ruim |= not passou
        print(f"{g:8} WER {wer:6.1%}  frases perfeitas {certas}/{len(ref)}  limite {LIMITE[g]:.0%}  {'ok' if passou else 'PIOROU'}")
        if op.v or not passou:
            for r, h, b in zip(ref, hip, bruto):
                if r != h:
                    print(f"    era   {r}\n    ouviu {h}   [{b}]")
sys.exit(ruim)
