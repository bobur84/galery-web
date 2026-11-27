"""Сайт + туннель Cloudflare одной командой (для показа сайта другим людям).

python tools/tunnel.py

1. Собирает сайт (build.py).
2. Поднимает локальный сервер (как tools/serve.py) на свободном порту от 8020.
3. Запускает cloudflared (быстрый туннель *.trycloudflare.com), ждёт, пока ссылка
   реально откроется, копирует ссылку на /ru/ в буфер обмена и открывает её.
Всё работает в одном окне. Закрыли окно или нажали Enter — сайт и туннель остановлены.
Подробный журнал: tools/tunnel.log (в git не попадает).
"""
import datetime
import http.server
import os
import pathlib
import re
import shutil
import socket
import subprocess
import sys
import threading
import time
import urllib.request
import webbrowser

TOOLS = pathlib.Path(__file__).resolve().parent
REPO = TOOLS.parent
LOG = TOOLS / "tunnel.log"
sys.path.insert(0, str(TOOLS))
import serve  # noqa: E402  — тот же обработчик, что у локального сервера

_log = open(LOG, "w", encoding="utf-8")
_lock = threading.Lock()


def log(msg, show=True):
    line = f"{datetime.datetime.now():%H:%M:%S} {msg}"
    with _lock:
        _log.write(line + "\n")
        _log.flush()
    if show:
        print(msg, flush=True)


def stop(msg, code=1):
    log("[!] " + msg)
    try:
        input("\nНажмите Enter, чтобы закрыть окно...")
    except EOFError:
        pass
    sys.exit(code)


class Server(http.server.ThreadingHTTPServer):
    # Через туннель браузер просит 15–20 фото разом. У стандартного сервера очередь
    # подключений всего 5 — лишние Windows отбивает («connection refused»), и часть
    # фото не грузится. 128 хватает с запасом.
    request_queue_size = 128
    daemon_threads = True


class Handler(serve.Handler):
    def log_message(self, fmt, *args):  # запросы — только в журнал, не в окно
        log("http " + (fmt % args), show=False)


def free_port(start=8020):
    for port in range(start, start + 20):
        with socket.socket() as s:
            try:
                s.bind(("127.0.0.1", port))
                return port
            except OSError:
                continue
    stop("Не нашёл свободный порт 8020–8039.")


def http_ok(url, timeout=5):
    try:
        with urllib.request.urlopen(url, timeout=timeout) as r:
            return r.status == 200
    except Exception as e:  # noqa: BLE001
        log(f"проверка {url}: {e}", show=False)
        return False


def dns_ready(host):
    """Есть ли адрес туннеля — спрашиваем DNS Cloudflare (1.1.1.1) напрямую.
    Свой DNS (Windows и роутер) раньше времени не трогаем: если спросить его до того,
    как адрес появился, он запомнит «адреса нет» на несколько минут
    (DNS_PROBE_FINISHED_NXDOMAIN в браузере)."""
    try:
        r = subprocess.run(["nslookup", host, "1.1.1.1"], capture_output=True, text=True,
                           encoding="utf-8", errors="replace", timeout=10,
                           creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0))
        out = (r.stdout or "") + (r.stderr or "")
        log(f"nslookup {host}: " + " | ".join(out.split()), show=False)
        tail = out.split(host, 1)[1] if host in out else ""
        # после имени хоста должен быть хоть один IP (подписи у nslookup зависят от языка Windows)
        return bool(re.search(r"\b\d{1,3}(\.\d{1,3}){3}\b|[0-9a-f]{1,4}:[0-9a-f:]+:[0-9a-f]{1,4}", tail, re.I))
    except Exception as e:  # noqa: BLE001
        log(f"nslookup {host}: {e}", show=False)
        return False


def find_cloudflared():
    for p in (shutil.which("cloudflared"),
              os.path.expandvars(r"%ProgramFiles(x86)%\cloudflared\cloudflared.exe"),
              os.path.expandvars(r"%ProgramFiles%\cloudflared\cloudflared.exe")):
        if p and os.path.exists(p):
            return p
    return None


def main():
    log(f"Журнал: {LOG}", show=False)

    print("[1/3] Сборка сайта...", flush=True)
    env = dict(os.environ, PYTHONIOENCODING="utf-8")
    b = subprocess.run([sys.executable, "build.py"], cwd=REPO, capture_output=True, text=True,
                       encoding="utf-8", errors="replace", env=env)
    log("build.py:\n" + (b.stdout or "") + (b.stderr or ""), show=False)
    if b.returncode != 0:
        print(b.stdout, b.stderr)
        stop("Сборка не прошла — ошибка выше.")

    port = free_port()
    cat = serve.catalogs_dir(None)
    Handler.roots = [str(serve.SITE)] + ([str(cat)] if cat.is_dir() else [])
    srv = Server(("127.0.0.1", port),
                                          lambda *a: Handler(*a, directory=str(serve.SITE)))
    threading.Thread(target=srv.serve_forever, daemon=True).start()
    local = f"http://127.0.0.1:{port}/ru/"
    if not http_ok(local):
        stop(f"Сайт не отвечает на {local} — подробности в {LOG}")
    log(f"[2/3] Сайт работает: {local}")
    webbrowser.open(local)

    cf = find_cloudflared()
    if not cf:
        print("\n    Установите cloudflared одной командой:\n    winget install --id Cloudflare.cloudflared\n")
        stop("cloudflared не установлен. Сайт у вас при этом работает — пока окно открыто.", 1)

    print("[3/3] Туннель Cloudflare — жду ссылку...", flush=True)
    proc = subprocess.Popen([cf, "tunnel", "--no-autoupdate", "--url", f"http://127.0.0.1:{port}"],
                            stdout=subprocess.PIPE, stderr=subprocess.STDOUT, text=True,
                            encoding="utf-8", errors="replace",
                            creationflags=getattr(subprocess, "CREATE_NO_WINDOW", 0))
    found = {}
    got = threading.Event()

    def read():
        for line in proc.stdout:
            log("cloudflared " + line.rstrip(), show=False)
            m = re.search(r"https://[a-z0-9-]+\.trycloudflare\.com", line)
            if m and "url" not in found:
                found["url"] = m.group(0)
                got.set()
        log("cloudflared завершился", show=False)
        got.set()

    threading.Thread(target=read, daemon=True).start()
    got.wait(60)
    url = found.get("url")
    if not url:
        proc.kill()
        stop(f"Ссылка не появилась — подробности в {LOG}")

    public = url + "/ru/"
    host = url.split("//", 1)[1]
    print("    ссылка получена, жду, пока Cloudflare её зарегистрирует...", flush=True)
    for _ in range(45):
        if proc.poll() is not None:
            stop(f"cloudflared остановился — подробности в {LOG}")
        if dns_ready(host):
            break
        time.sleep(2)
    else:
        log("Cloudflare долго регистрирует адрес — даю ссылку всё равно, обычно оживает за минуту.")
    time.sleep(3)
    # на всякий случай стираем у Windows старые ответы «адреса нет»
    subprocess.run("ipconfig /flushdns", shell=True, capture_output=True)
    for _ in range(10):
        if http_ok(public, timeout=8):
            break
        time.sleep(2)

    try:
        subprocess.run("clip", input=public.encode("utf-8"), check=False, shell=True)
    except Exception:  # noqa: BLE001
        pass
    webbrowser.open(public)
    log("")
    log("  ============================================================")
    log("   Сайт работает")
    log(f"   У вас:        {local}")
    log(f"   Для других:   {public}")
    log("   (ссылка уже скопирована — просто вставьте Ctrl+V)")
    log("  ============================================================")
    log("")
    print("Окно не закрывайте, пока ссылкой пользуются.")
    print("Остановить сайт и туннель — нажмите Enter (или закройте окно).", flush=True)

    def watch():
        proc.wait()
        log("[!] Туннель остановился. Запустите файл заново.")

    threading.Thread(target=watch, daemon=True).start()
    try:
        input()
    except (EOFError, KeyboardInterrupt):
        pass
    proc.terminate()
    srv.shutdown()
    log("Остановлено.")


if __name__ == "__main__":
    main()
