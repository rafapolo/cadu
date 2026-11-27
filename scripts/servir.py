"""Servidor estático para public/ com os tipos MIME certos (.mjs, .wasm, .onnx).

  python3 scripts/servir.py            # http://localhost:8931, 1 thread de inferência
  python3 scripts/servir.py --threads  # liga COOP/COEP → crossOriginIsolated → multithread no WASM
"""
import argparse, functools, http.server, mimetypes
from pathlib import Path

p = argparse.ArgumentParser()
p.add_argument("--porta", type=int, default=8931)
p.add_argument("--threads", action="store_true", help="envia COOP/COEP (habilita SharedArrayBuffer)")
a = p.parse_args()

for ext, tipo in {".mjs": "text/javascript", ".js": "text/javascript", ".wasm": "application/wasm",
                  ".onnx": "application/octet-stream", ".data": "application/octet-stream"}.items():
    mimetypes.add_type(tipo, ext)

class H(http.server.SimpleHTTPRequestHandler):
    def end_headers(self):
        if a.threads:
            self.send_header("Cross-Origin-Opener-Policy", "same-origin")
            self.send_header("Cross-Origin-Embedder-Policy", "require-corp")
        self.send_header("Cache-Control", "no-cache")
        super().end_headers()

raiz = Path(__file__).resolve().parent.parent / "public"
print(f"servindo {raiz} em http://localhost:{a.porta}  (threads: {'sim' if a.threads else 'não'})")
http.server.ThreadingHTTPServer(("127.0.0.1", a.porta), functools.partial(H, directory=str(raiz))).serve_forever()
