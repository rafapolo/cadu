"""Quantiza o cadu: int8 só no encoder de texto (enc_p) e no flow; o resto guardado em fp16.

O vocoder (dec) e o preditor de duração (dp) não vão para int8. O que mais pesa é o vocoder:
int8 em tudo dá 1,6× a variação natural; tirar só o dp quase não muda (1,57×);
manter dec+dp fora do int8 cai para ~0,58× (mel + DTW, ver scripts/testar_quantizacao.py).
As durações ainda variam levemente em todas as variantes int8.

Os pesos fp32 que sobram (dec, dp) são guardados em fp16, com um Cast para fp32 no grafo: a conta
continua em fp32, só o arquivo encolhe (−4,5 MB; −4,2 MB com gzip). A distância ao fp32 não muda
(0,56× contra 0,59×, dentro do ruído da métrica).

Uso: python scripts/quantizar.py entrada.onnx saida.onnx
"""
import sys
import numpy as np
import onnx
from onnx import TensorProto, helper, numpy_helper


def arredondar(a, bits=4):
    """Zera os `bits` finais de cada fp16, arredondando. O arquivo tem o mesmo tamanho, mas comprime melhor:
    −0,9 MB no gzip, com ruído de −49 dB nos pesos e a mesma distância ao fp32 (0,52× a variação natural)."""
    u, passo = a.view(np.uint16).astype(np.uint32), 1 << bits
    mod = np.minimum(((u & 0x7FFF) + passo // 2) // passo * passo, 0x7BFF)
    return (mod | (u & 0x8000)).astype(np.uint16).view(np.float16)


def guardar_em_fp16(m, minimo=1024):
    """Troca cada peso fp32 com ≥ minimo valores por um fp16 + Cast(fp32) com o nome original."""
    g, pesos, casts = m.graph, [], []
    for t in g.initializer:
        a = numpy_helper.to_array(t)
        if a.dtype == np.float32 and a.size >= minimo:
            h = numpy_helper.from_array(arredondar(a.astype(np.float16)), t.name + "_fp16")
            pesos.append(h)
            casts.append(helper.make_node("Cast", [h.name], [t.name], to=TensorProto.FLOAT, name=t.name + "_cast"))
        else:
            pesos.append(t)
    del g.initializer[:]; g.initializer.extend(pesos)
    nos = list(g.node); del g.node[:]; g.node.extend(casts + nos)
    return len(casts)


if __name__ == "__main__":
    from onnxruntime.quantization import quantize_dynamic, QuantType
    entrada, saida = sys.argv[1], sys.argv[2]
    m = onnx.load(entrada)
    manter_fp32 = [n.name for n in m.graph.node if n.name.startswith(("/dp/", "/dec/"))]
    quantize_dynamic(entrada, saida, weight_type=QuantType.QUInt8, per_channel=True,
                     op_types_to_quantize=["MatMul", "Conv"], nodes_to_exclude=manter_fp32)
    q = onnx.load(saida)
    n16 = guardar_em_fp16(q)
    onnx.save(q, saida)
    print(f"{saida}: {len(manter_fp32)} nós fora do int8, {n16} pesos guardados em fp16")
