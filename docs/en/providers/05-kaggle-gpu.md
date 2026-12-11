**English** · [Português (Brasil)](../../pt-br/providers/05-kaggle-gpu.md)

# Kaggle GPU as a custom provider

> Experimental and community-supported. The endpoint exists only while a Kaggle notebook session runs.

Kaggle notebooks come with a free GPU allowance. [`examples/kaggle/freellmapi-kaggle-gpu-provider.ipynb`](../../../examples/kaggle/freellmapi-kaggle-gpu-provider.ipynb) (Portuguese: [`freellmapi-kaggle-gpu-provider-pt-br.ipynb`](../../../examples/kaggle/freellmapi-kaggle-gpu-provider-pt-br.ipynb)) runs open-weight models on that GPU with [Ollama](https://ollama.com) and publishes an OpenAI-compatible `/v1` URL. You add that URL to FreeLLMAPI as a custom provider. FreeLLMAPI itself keeps running wherever it already runs.

```
FreeLLMAPI ──HTTPS + Bearer token──> Cloudflare quick tunnel ──> auth_proxy.py ──> Ollama (GPU)
```

Ollama has no authentication of its own. The notebook keeps Ollama on `127.0.0.1` and puts [`auth_proxy.py`](../../../examples/kaggle/auth_proxy.py) in front of it. This small standard-library proxy forwards `/v1/*` only when the request carries `Authorization: Bearer <token>`, answers 401 otherwise, and streams responses so SSE works. The notebook embeds the same file.

## 1. Set up the notebook

1. On kaggle.com choose **Create → New Notebook**, then **File → Import Notebook** and upload `freellmapi-kaggle-gpu-provider.ipynb`.
2. **Settings → Accelerator: GPU T4 x2** (or P100). **Settings → Internet: On**. Internet needs a phone-verified account.
3. **Add-ons → Secrets**: add `FREELLMAPI_GPU_TOKEN` and attach it to the notebook. Use a long random value, e.g. `python -c "import secrets; print(secrets.token_urlsafe(32))"`. Without the secret, the notebook generates a new token each session and you have to update FreeLLMAPI every time.

## 2. Choose models

Edit `MODELS` in the first code cell. The entries are Ollama tags from [ollama.com/library](https://ollama.com/library). The weights download at the start of every session, so pick sizes that fit:

| GPU | Memory | Fits comfortably (4-bit) |
| --- | --- | --- |
| T4 x2 | 2 × 16 GB, split automatically by Ollama | models up to about 30B parameters, e.g. `qwen3:14b`, `gemma3:27b`, `qwen3:30b` |
| P100 | 16 GB | models up to about 14B parameters |

`CONTEXT_LENGTH` and `NUM_PARALLEL` trade VRAM for context and concurrency. If `ollama ps` shows a model partly on CPU, reduce one of them or pick a smaller model.

## 3. Run and connect

**Run All.** The notebook installs Ollama, pulls and pre-loads the models, starts the proxy, opens a Cloudflare quick tunnel, and sends a test request through the public URL. Then it prints the values to use:

- **Dashboard:** **Keys → Add a custom OpenAI-compatible model**. Type *Chat*. Base URL `https://<random>.trycloudflare.com/v1`. API key: your `FREELLMAPI_GPU_TOKEN`. Model id as in `MODELS`, e.g. `qwen3:14b`.
- **Declarative config:** the notebook prints a ready `customProviders` entry for [`FREEAPI_CONFIG_PATH` / `FREEAPI_CONFIG_JSON`](../install/01-install.md#declarative-startup-config):

  ```json
  {
    "customProviders": [{
      "baseUrl": "https://<random>.trycloudflare.com/v1",
      "apiKey": "<FREELLMAPI_GPU_TOKEN>",
      "label": "Kaggle GPU",
      "models": [{ "model": "qwen3:14b", "supportsTools": true }]
    }]
  }
  ```

Request it as `qwen3:14b` (or `custom:qwen3:14b`), or let `auto` routing pick it alongside the hosted providers. When the session ends, requests to it fail and FreeLLMAPI fails over to the next provider as usual.

## Session lifetime

The quick-tunnel URL changes every session. Update the custom provider's base URL each time. With a fixed `FREELLMAPI_GPU_TOKEN`, the key stays the same.

Interactive sessions stop after a period of inactivity, and every session has a maximum length. The notebook's last cell keeps the session busy for `KEEP_ALIVE_HOURS` and prints the URL every 10 minutes. To run without a browser tab open, use **Save Version → Save & Run All**. The committed run keeps going until that cell finishes or Kaggle's limit is reached, and counts against your weekly GPU quota the whole time. Kaggle's limits change, so check your quota on the Kaggle settings page.

Check Kaggle's terms of use for whether serving an API from a notebook is allowed for your use case. Kaggle may stop sessions it considers abusive.

## Slow first tokens

The free GPUs are slow compared with hosted APIs, especially on long prompts. If FreeLLMAPI gives up before the first token arrives, raise the custom-provider timeout:

```bash
PROVIDER_TIMEOUT_CUSTOM=300000   # 5 minutes to first byte
```

See [environment variables](../env/01-variables.md) for `PROVIDER_TIMEOUT_<PLATFORM>` and `PROVIDER_STREAM_STALL_TIMEOUT_<PLATFORM>`.

## Troubleshooting

### `No GPU found`

The accelerator is off. Choose **GPU T4 x2** or **P100** under **Settings → Accelerator** and restart the session.

### Very slow responses, or `ollama ps` shows `CPU`

The model does not fit in VRAM. Choose a smaller model or a smaller `CONTEXT_LENGTH`. See `/kaggle/tmp/ollama.log`.

### FreeLLMAPI gets 401 from the custom provider

The API key saved in FreeLLMAPI does not match `FREELLMAPI_GPU_TOKEN`. This often happens when the notebook generated a one-session token because the secret was not attached.

### FreeLLMAPI gets connection errors

The session ended or the tunnel URL changed. Restart the notebook and update the base URL.
