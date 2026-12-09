#!/usr/bin/env python3
"""Host nativo da extensão "Chat MedGemma (Ollama)".

O Chrome inicia este programa quando a janela de chat é aberta. Ele verifica se o
servidor do Ollama está respondendo e, se não estiver, roda `ollama serve` em
segundo plano (o servidor continua ligado depois que a janela fecha).

Protocolo de Native Messaging: cada mensagem é um JSON precedido de 4 bytes com o
tamanho (ordem de bytes nativa).
"""
import json
import os
import shutil
import struct
import subprocess
import sys
import time
import urllib.request

HERE = os.path.dirname(os.path.abspath(__file__))
CONFIG_FILE = os.path.join(HERE, "config.json")
LOG_FILE = os.path.join(HERE, "ollama-serve.log")
API = "http://127.0.0.1:11434"


def read_message():
    raw_len = sys.stdin.buffer.read(4)
    if len(raw_len) < 4:
        return None
    (length,) = struct.unpack("=I", raw_len)
    return json.loads(sys.stdin.buffer.read(length).decode("utf-8"))


def send_message(obj):
    data = json.dumps(obj).encode("utf-8")
    sys.stdout.buffer.write(struct.pack("=I", len(data)))
    sys.stdout.buffer.write(data)
    sys.stdout.buffer.flush()


def load_config():
    try:
        with open(CONFIG_FILE, encoding="utf-8") as f:
            return json.load(f)
    except (OSError, ValueError):
        return {}


def server_version():
    try:
        with urllib.request.urlopen(API + "/api/version", timeout=1.5) as r:
            return json.load(r).get("version")
    except Exception:
        return None


def find_ollama(config):
    candidates = [config.get("ollama_path"), shutil.which("ollama")]
    if sys.platform == "darwin":
        candidates += [
            "/usr/local/bin/ollama",
            "/opt/homebrew/bin/ollama",
            "/Applications/Ollama.app/Contents/Resources/ollama",
        ]
    elif os.name == "nt":
        local = os.environ.get("LOCALAPPDATA", "")
        candidates += [
            os.path.join(local, "Programs", "Ollama", "ollama.exe"),
            r"C:\Program Files\Ollama\ollama.exe",
        ]
    else:
        candidates += ["/usr/local/bin/ollama", "/usr/bin/ollama", os.path.expanduser("~/.local/bin/ollama")]
    for c in candidates:
        if c and os.path.isfile(c) and os.access(c, os.X_OK):
            return c
    return None


def start_server(config):
    exe = find_ollama(config)
    if not exe:
        return "Ollama não encontrado. Instale em https://ollama.com ou informe o caminho em host/config.json."
    env = dict(os.environ)
    env.setdefault("OLLAMA_ORIGINS", "chrome-extension://*")
    env.update({k: str(v) for k, v in (config.get("env") or {}).items()})
    log = open(LOG_FILE, "ab")
    kwargs = dict(stdin=subprocess.DEVNULL, stdout=log, stderr=log, env=env, close_fds=True)
    if os.name == "nt":
        flags = 0x00000008 | 0x00000200 | 0x08000000  # DETACHED | NEW_PROCESS_GROUP | NO_WINDOW
        try:
            subprocess.Popen([exe, "serve"], creationflags=flags | 0x01000000, **kwargs)  # + BREAKAWAY_FROM_JOB
        except OSError:
            subprocess.Popen([exe, "serve"], creationflags=flags, **kwargs)
    else:
        subprocess.Popen([exe, "serve"], start_new_session=True, **kwargs)
    return None


def handle(msg):
    cmd = (msg or {}).get("cmd")
    if cmd == "ping":
        return {"ok": True}
    if cmd != "ensure":
        return {"ok": False, "error": f"Comando desconhecido: {cmd}"}

    version = server_version()
    if version:
        return {"ok": True, "started": False, "version": version}

    error = start_server(load_config())
    if error:
        return {"ok": False, "error": error}

    deadline = time.time() + 30
    while time.time() < deadline:
        version = server_version()
        if version:
            return {"ok": True, "started": True, "version": version}
        time.sleep(0.3)
    return {"ok": False, "error": f"O Ollama não respondeu em 30 s. Veja o log em {LOG_FILE}"}


def main():
    msg = read_message()
    try:
        reply = handle(msg)
    except Exception as e:  # nunca deixar o Chrome sem resposta
        reply = {"ok": False, "error": repr(e)}
    send_message(reply)


if __name__ == "__main__":
    main()
