"""Quantiza o cadu para int8 só no encoder de texto (enc_p) e no flow.

O vocoder (dec) e o preditor de duração (dp) ficam em fp32. O que mais pesa é o vocoder:
int8 em tudo dá 1,6× a variação natural; tirar só o dp quase não muda (1,57×);
manter dec+dp em fp32 cai para ~0,58× (mel + DTW, ver scripts/testar_quantizacao.py).
As durações ainda variam levemente em todas as variantes int8.

Uso: python scripts/quantizar.py entrada.onnx saida.onnx
"""
import sys
import onnx
from onnxruntime.quantization import quantize_dynamic, QuantType

entrada, saida = sys.argv[1], sys.argv[2]
m = onnx.load(entrada)
manter_fp32 = [n.name for n in m.graph.node if n.name.startswith(("/dp/", "/dec/"))]
quantize_dynamic(entrada, saida, weight_type=QuantType.QUInt8, per_channel=True,
                 op_types_to_quantize=["MatMul", "Conv"], nodes_to_exclude=manter_fp32)
print(f"{saida}: {len(manter_fp32)} nós mantidos em fp32")
