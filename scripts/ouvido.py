"""Partes comuns de avaliar_voz.py e varrer_texto.py: o cadu fala, o ASR ouve, e os dois lados viram a mesma forma."""
import json, re, subprocess
from pathlib import Path

import onnx_asr
from num2words import num2words

R = Path(__file__).resolve().parent.parent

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


def dividir(texto):
    """As frases como o cadu as lê (normalizar + dividirFrases)."""
    js = f"import{{readFileSync}}from'fs';import{{normalizar,dividirFrases}}from'{(R / 'public/normalizar.js').as_uri()}';process.stdout.write(JSON.stringify(dividirFrases(normalizar(readFileSync(0,'utf8')))))"
    return json.loads(subprocess.run(["node", "--input-type=module", "-e", js], input=texto, capture_output=True, text=True, check=True).stdout)


def carregar_asr():
    return onnx_asr.load_model("alefiury/parakeet-tdt-0.6b-v3-ptBR-TAGARELA-onnx", quantization="int8")


def falar(texto, saida, cli=R / "bin/cadu.mjs", extra=()):
    """Fala o texto e devolve o caminho de um WAV de 16 kHz, que é o que o ASR lê. `saida` é o caminho sem extensão."""
    subprocess.run(["node", str(Path(cli).resolve()), *extra, "-o", f"{saida}.mp3", "--", texto], check=True, capture_output=True)
    subprocess.run(["ffmpeg", "-v", "error", "-y", "-i", f"{saida}.mp3", "-ar", "16000", "-ac", "1", f"{saida}.wav"], check=True)
    return f"{saida}.wav"
