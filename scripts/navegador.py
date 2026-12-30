# /// script
# requires-python = ">=3.10"
# dependencies = ["playwright==1.66.1"]
# ///
"""Abre o cadu em chromium e webkit (o motor do Safari), manda falar e recarrega. Falha se algo der erro.

    uv run scripts/navegador.py          # public/ num servidor local e dist/cadu.html por file://
    uv run scripts/navegador.py webkit   # um motor só (no CI, cada um tem a sua máquina)
    uv run scripts/navegador.py --vivo   # o site publicado, e confere que ele é este código

Pega o que os testes de node não veem: módulo que não carrega, worker que quebra, o 304 que o Safari recusava
na segunda visita, o arquivo único desatualizado. Se faltar navegador: uv run --with playwright playwright install chromium webkit
"""
import subprocess, sys, time, urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from playwright.sync_api import sync_playwright

R = Path(__file__).resolve().parent.parent
SITE, PORTA = "https://rafapolo.github.io/cadu/", 8961
vivo = "--vivo" in sys.argv
motores = [m for m in ("chromium", "webkit") if m in sys.argv] or ["chromium", "webkit"]
erros = []


def confere(pagina, nome):
    pagina.wait_for_selector("#ler:not([disabled])", timeout=60_000)
    pagina.evaluate("window.__ultimo = null")
    pagina.fill("#texto", "Oi. Por favor, fale do MCMV e das UFs.")
    pagina.click("#ler")
    pagina.wait_for_function("!!window.__ultimo", timeout=60_000)
    print(f"  ok  {nome}: {pagina.evaluate('JSON.stringify(window.__ultimo)')[:110]}")


def baixado(caminho):
    """O Pages leva até uns minutos para trocar a cópia: tenta por 3 min."""
    local = (R / "public" / caminho).read_bytes()
    for _ in range(18):
        try:
            if urllib.request.urlopen(f"{SITE}{caminho}?t={time.time()}", timeout=30).read() == local:
                return True
        except OSError:
            pass
        time.sleep(10)
    return False


def visita(motor):
    """Um Playwright por motor: os dois rodam ao mesmo tempo."""
    with sync_playwright() as pw:
        navegador = getattr(pw, motor).launch()
        try:
            for url in alvos:
                pagina = navegador.new_page()
                nome = f"{motor} {url[:30]}"
                pagina.on("pageerror", lambda e, n=nome: erros.append(f"{n}: {e}"))
                pagina.on("console", lambda m, n=nome: m.type == "error" and erros.append(f"{n}: {m.text[:200]}"))
                try:
                    pagina.goto(url)
                    if url.startswith("http"):
                        pagina.wait_for_timeout(900)  # na 1ª visita a página recarrega sozinha, para o service worker assumir
                    confere(pagina, nome)
                    if url.startswith("http"):
                        pagina.reload()
                        confere(pagina, nome + " (2ª visita)")
                except Exception as e:
                    erros.append(f"{nome}: {str(e)[:300]}")
                pagina.close()
        finally:
            navegador.close()


servidor = None
with ThreadPoolExecutor(7) as ex:
    if vivo:
        arquivos = ["pronuncia.js", "fonemas.js", "audio.js", "normalizar.js", "cadu.js", "cadu-worker.js", "models/cadu-int8.onnx"]
        erros += [f"{c} no ar não é o deste código" for c, ok in zip(arquivos, ex.map(baixado, arquivos)) if not ok]
        alvos = [SITE]
    else:
        subprocess.run([sys.executable, R / "scripts/build_arquivo.py"], check=True)
        servidor = subprocess.Popen([sys.executable, R / "scripts/servir.py", "--porta", str(PORTA)], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        time.sleep(1)
        alvos = [f"http://localhost:{PORTA}/", (R / "dist/cadu.html").as_uri()]
    try:
        for f in [ex.submit(visita, m) for m in motores]:
            f.result()
    finally:
        if servidor:
            servidor.terminate()
if erros:
    sys.exit("FALHOU\n  " + "\n  ".join(erros))
print("navegador: tudo certo")
