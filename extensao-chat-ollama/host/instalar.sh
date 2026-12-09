#!/usr/bin/env bash
# Instala o host nativo da extensão "Chat MedGemma (Ollama)" no Mac ou Linux.
# Uso: bash instalar.sh
set -e
NAME="com.chat_ollama.launcher"
EXT_ID="bkdpocabhlahoabnmlndabelgmpheieb"
DIR="$(cd "$(dirname "$0")" && pwd)"
HOST="$DIR/ollama_host.py"

if ! command -v python3 >/dev/null 2>&1; then
  echo "Python 3 não encontrado. No Mac rode: xcode-select --install   (ou instale em python.org)"
  exit 1
fi
chmod +x "$HOST"

# Guarda o caminho do Ollama, porque o Chrome inicia o host com um PATH reduzido.
OLLAMA_BIN="$(command -v ollama || true)"
if [ -n "$OLLAMA_BIN" ]; then
  printf '{\n  "ollama_path": "%s"\n}\n' "$OLLAMA_BIN" > "$DIR/config.json"
  echo "Ollama encontrado em: $OLLAMA_BIN"
else
  echo "Aviso: Ollama não encontrado no PATH. Instale em https://ollama.com e rode este instalador de novo."
fi

if [ "$(uname)" = "Darwin" ]; then
  BASE="$HOME/Library/Application Support"
  DIRS=("$BASE/Google/Chrome" "$BASE/Google/Chrome Beta" "$BASE/Chromium" "$BASE/BraveSoftware/Brave-Browser" "$BASE/Microsoft Edge")
else
  BASE="$HOME/.config"
  DIRS=("$BASE/google-chrome" "$BASE/google-chrome-beta" "$BASE/chromium" "$BASE/BraveSoftware/Brave-Browser" "$BASE/microsoft-edge")
fi

for B in "${DIRS[@]}"; do
  mkdir -p "$B/NativeMessagingHosts"
  cat > "$B/NativeMessagingHosts/$NAME.json" <<JSON
{
  "name": "$NAME",
  "description": "Liga o servidor do Ollama para a extensão Chat MedGemma",
  "path": "$HOST",
  "type": "stdio",
  "allowed_origins": ["chrome-extension://$EXT_ID/"]
}
JSON
done
echo "Pronto! Host instalado. Feche e reabra a janela de chat da extensão."
