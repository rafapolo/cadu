"""Compara variantes int8 do cadu com o fp32 (diagnóstico; não faz parte do build).

Métrica: distância entre espectrogramas mel alinhados por DTW (as durações mudam
levemente com a quantização, então comparar quadro a quadro sem alinhar engana).
Referência: a distância entre duas gerações fp32, uma sem ruído e outra com o ruído
padrão do modelo, que é a variação natural entre duas falas da mesma voz.

Uso (da raiz do projeto, depois do build):
  uv run --with onnx --with onnxruntime --with piper-tts --with soundfile python scripts/testar_quantizacao.py
Saída: tabela no terminal + build/quant/*.onnx e *.wav para ouvir.
"""
import os
from pathlib import Path
import numpy as np, onnx, onnxruntime as ort, soundfile as sf
from onnxruntime.quantization import quantize_dynamic, QuantType
from piper import PiperVoice
import sys; sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from quantizar import guardar_em_fp16

FP32, CFG = "build/tmp/cadu-fp32.onnx", "public/models/cadu.json"  # o build.sh baixa o fp32 em build/tmp
OUT = Path("build/quant"); OUT.mkdir(parents=True, exist_ok=True)
FRASES = ["Numa manhã de sábado, a feira da praça amanheceu cheia de gente.",
          "Alguém perguntou quanto custava a mexerica, e a vendedora respondeu, rindo: pra você, três reais o quilo!",
          "O trânsito da Marginal está parado de novo."]

m = onnx.load(FP32)
nos = lambda *pre: [n.name for n in m.graph.node if n.name.startswith(pre)]
VARIANTES = {
    "int8 em tudo": dict(),
    "int8 sem dp": dict(nodes_to_exclude=nos("/dp/")),
    "int8 só enc_p+flow": dict(nodes_to_exclude=nos("/dp/", "/dec/"), per_channel=True),
    "int8 só enc_p+flow, resto fp16 (build)": dict(nodes_to_exclude=nos("/dp/", "/dec/"), per_channel=True),
}

voz = PiperVoice.load(FP32, config_path=CFG)
ids = [voz.phonemes_to_ids(s) for f in FRASES for s in voz.phonemize(f)]
opts = ort.SessionOptions(); opts.intra_op_num_threads = 1

def gerar(s, i, ns=0.0, nw=0.0):
    x = np.array([i], dtype=np.int64)
    return s.run(None, {"input": x, "input_lengths": np.array([x.shape[1]], dtype=np.int64),
                        "scales": np.array([ns, 1.0, nw], dtype=np.float32)})[0].squeeze()

def mel(a, sr=22050, n=1024, h=256, nm=80):
    fr = np.lib.stride_tricks.sliding_window_view(a, n)[::h] * np.hanning(n)
    S = np.abs(np.fft.rfft(fr)) ** 2
    f = np.linspace(0, sr / 2, S.shape[1]); hz2mel = lambda x: 2595 * np.log10(1 + x / 700)
    pts = np.interp(np.linspace(hz2mel(0), hz2mel(sr / 2), nm + 2), hz2mel(f), f)
    fb = np.array([np.clip(np.minimum((f - pts[i]) / (pts[i + 1] - pts[i]), (pts[i + 2] - f) / (pts[i + 2] - pts[i + 1])), 0, None) for i in range(nm)])
    return np.log10(S @ fb.T + 1e-6)

def dtw(A, B, banda=60):
    D = np.sqrt(((A[:, None] - B[None]) ** 2).mean(-1)); n, k = D.shape
    C = np.full((n + 1, k + 1), np.inf); C[0, 0] = 0
    for i in range(1, n + 1):
        for j in range(max(1, i - banda), min(k, i + banda) + 1):
            C[i, j] = D[i - 1, j - 1] + min(C[i - 1, j], C[i, j - 1], C[i - 1, j - 1])
    return C[n, k] / (n + k)

np.random.seed(0)
ref = ort.InferenceSession(FP32, opts, providers=["CPUExecutionProvider"])
R = [mel(gerar(ref, i)) for i in ids]
base = np.mean([dtw(mel(gerar(ref, i, 0.5, 0.333)), r) for i, r in zip(ids, R)])
print(f"{'fp32 com ruído (variação natural)':34} {os.path.getsize(FP32)/1e6:5.1f} MB  dist={base:.3f}  (referência)")
sf.write(OUT / "fp32.wav", np.concatenate([gerar(ref, i, 0.5, 0.333) for i in ids]), 22050)

for nome, kw in VARIANTES.items():
    p = OUT / (nome.split(" (")[0].replace(" ", "_").replace("+", "_").replace(",", "") + ".onnx")
    quantize_dynamic(FP32, str(p), weight_type=QuantType.QUInt8, op_types_to_quantize=["MatMul", "Conv"], **kw)
    if "fp16" in nome: q = onnx.load(str(p)); guardar_em_fp16(q); onnx.save(q, str(p))
    s = ort.InferenceSession(str(p), opts, providers=["CPUExecutionProvider"])
    d = np.mean([dtw(mel(gerar(s, i)), r) for i, r in zip(ids, R)])
    print(f"{nome:34} {p.stat().st_size/1e6:5.1f} MB  dist={d:.3f}  ({d/base:.2f}× a variação natural)")
    sf.write(p.with_suffix(".wav"), np.concatenate([gerar(s, i, 0.5, 0.333) for i in ids]), 22050)
