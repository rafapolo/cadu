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
import argparse, json, re, subprocess, sys, tempfile
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import jiwer, onnx_asr
from num2words import num2words

R = Path(__file__).resolve().parent.parent
LIMITE = {"texto": 0.05, "numeros": 0.06, "palavras": 0.08}  # folga sobre o medido no README
ap = argparse.ArgumentParser()
ap.add_argument("--cli", type=Path, default=R / "bin/cadu.mjs")
ap.add_argument("--sorteios", type=int, default=3)
ap.add_argument("-v", action="store_true", help="mostra todas as frases em que houve erro")
op = ap.parse_args()

grupos = {g: v for g, v in json.loads((R / "scripts/frases_avaliacao.json").read_text()).items() if g != "_"}

# O ASR escreve "R$ 2,5 milhões" ou "duas" como quiser: os dois lados viram a mesma forma, por extenso e no
# masculino, para a conta medir a fala e não a grafia. (O gênero é coberto pelos testes unitários.)
NORMALIZAR = "import{normalizar}from'%s';process.stdout.write(JSON.stringify(JSON.parse(require('fs').readFileSync(0)).map(normalizar)))"


def canonico(textos):
    js = NORMALIZAR % (R / "public/normalizar.js").as_uri()
    js = js.replace("require('fs').readFileSync(0)", "readFileSync(0)").replace("import{", "import{readFileSync}from'fs';import{", 1)
    saida = json.loads(subprocess.run(["node", "--input-type=module", "-e", js], input=json.dumps(textos), capture_output=True, text=True, check=True).stdout)
    return [forma(t) for t in saida]


def forma(t):
    t = t.lower().replace("catorze", "quatorze")
    t = re.sub(r"(\d+)[ºª]", lambda m: num2words(int(m[1]), lang="pt_BR", to="ordinal"), t)
    t = re.sub(r"\d+(?:,\d+)?", lambda m: num2words(float(m[0].replace(",", ".")) if "," in m[0] else int(m[0]), lang="pt_BR"), t)
    for a, b in [(r"\buma\b", "um"), (r"\bduas\b", "dois"), (r"entas\b", "entos"), (r"\bii\b", "segundo"), (r"\bxix\b", "dezenove"),
                 (r"\bj\b", "jota"), (r"\bà\b", "a"), (r"-", " "), (r"[^\w\s]", " ")]:
        t = re.sub(a, b, t)
    return re.sub(r"\s+", " ", t.replace("catorze", "quatorze")).strip()


asr = onnx_asr.load_model("alefiury/parakeet-tdt-0.6b-v3-ptBR-TAGARELA-onnx", quantization="int8")
ruim = False
with tempfile.TemporaryDirectory() as tmp:
    def falar(tarefa):
        g, i, k, texto = tarefa
        mp3, wav = f"{tmp}/{g}{i}_{k}.mp3", f"{tmp}/{g}{i}_{k}.wav"
        subprocess.run(["node", str(op.cli.resolve()), "-o", mp3, "--", texto], check=True, capture_output=True)
        subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", mp3, "-ar", "16000", "-ac", "1", wav], check=True)
        return wav

    for g, frases in grupos.items():
        tarefas = [(g, i, k, f["t"]) for i, f in enumerate(frases) for k in range(op.sorteios)]
        with ThreadPoolExecutor(3) as ex:
            wavs = list(ex.map(falar, tarefas))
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
