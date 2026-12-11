[English](../../en/providers/05-kaggle-gpu.md) · **Português (Brasil)**

# GPU do Kaggle como provedor personalizado

> Experimental e mantido pela comunidade. O endpoint só existe enquanto uma sessão de notebook do Kaggle está rodando.

Os notebooks do Kaggle vêm com uma cota gratuita de GPU. O [`examples/kaggle/freellmapi-kaggle-gpu-provider-pt-br.ipynb`](../../../examples/kaggle/freellmapi-kaggle-gpu-provider-pt-br.ipynb) roda modelos de pesos abertos nessa GPU com o [Ollama](https://ollama.com) e publica uma URL `/v1` compatível com a OpenAI. Você adiciona essa URL ao FreeLLMAPI como provedor personalizado. O FreeLLMAPI em si continua rodando onde já roda.

```
FreeLLMAPI ──HTTPS + token Bearer──> túnel rápido da Cloudflare ──> auth_proxy.py ──> Ollama (GPU)
```

O Ollama não tem autenticação própria. O notebook mantém o Ollama em `127.0.0.1` e coloca o [`auth_proxy.py`](../../../examples/kaggle/auth_proxy.py) na frente dele. Esse pequeno proxy, feito só com a biblioteca padrão do Python, encaminha `/v1/*` apenas quando a requisição traz `Authorization: Bearer <token>`, responde 401 nos outros casos e transmite as respostas aos poucos, para que o streaming SSE funcione. O notebook embute o mesmo arquivo.

## 1. Prepare o notebook

1. No kaggle.com, escolha **Create → New Notebook**, depois **File → Import Notebook**, e envie o `freellmapi-kaggle-gpu-provider-pt-br.ipynb`.
2. **Settings → Accelerator: GPU T4 x2** (ou P100). **Settings → Internet: On**. A internet exige uma conta verificada por telefone.
3. **Add-ons → Secrets**: adicione `FREELLMAPI_GPU_TOKEN` e anexe ao notebook. Use um valor longo e aleatório, por exemplo `python -c "import secrets; print(secrets.token_urlsafe(32))"`. Sem o segredo, o notebook gera um token novo a cada sessão e você precisa atualizar o FreeLLMAPI toda vez.

## 2. Escolha os modelos

Edite `MODELS` na primeira célula de código. Os itens são tags do Ollama em [ollama.com/library](https://ollama.com/library). Os pesos são baixados no início de cada sessão, então escolha tamanhos que caibam:

| GPU | Memória | Cabe com folga (4 bits) |
| --- | --- | --- |
| T4 x2 | 2 × 16 GB, divididos automaticamente pelo Ollama | modelos de até cerca de 30B parâmetros, por exemplo `qwen3:14b`, `gemma3:27b`, `qwen3:30b` |
| P100 | 16 GB | modelos de até cerca de 14B parâmetros |

`CONTEXT_LENGTH` e `NUM_PARALLEL` trocam memória de vídeo por contexto e concorrência. Se `ollama ps` mostrar um modelo parcialmente na CPU, reduza um deles ou escolha um modelo menor.

## 3. Execute e conecte

**Run All.** O notebook instala o Ollama, baixa e pré-carrega os modelos, inicia o proxy, abre um túnel rápido da Cloudflare e envia uma requisição de teste pela URL pública. Depois mostra os valores a usar:

- **Painel:** **Keys → Add a custom OpenAI-compatible model**. Tipo *Chat*. Base URL `https://<aleatório>.trycloudflare.com/v1`. Chave de API: o seu `FREELLMAPI_GPU_TOKEN`. Id do modelo como em `MODELS`, por exemplo `qwen3:14b`.
- **Configuração declarativa:** o notebook mostra uma entrada `customProviders` pronta para [`FREEAPI_CONFIG_PATH` / `FREEAPI_CONFIG_JSON`](../../en/install/01-install.md#declarative-startup-config):

  ```json
  {
    "customProviders": [{
      "baseUrl": "https://<aleatório>.trycloudflare.com/v1",
      "apiKey": "<FREELLMAPI_GPU_TOKEN>",
      "label": "Kaggle GPU",
      "models": [{ "model": "qwen3:14b", "supportsTools": true }]
    }]
  }
  ```

Peça o modelo como `qwen3:14b` (ou `custom:qwen3:14b`), ou deixe o roteamento `auto` escolhê-lo junto com os provedores hospedados. Quando a sessão termina, as requisições a ele falham e o FreeLLMAPI passa para o próximo provedor, como de costume.

## Duração da sessão

A URL do túnel rápido muda a cada sessão. Atualize a Base URL do provedor personalizado toda vez. Com um `FREELLMAPI_GPU_TOKEN` fixo, a chave continua a mesma.

Sessões interativas param depois de um período de inatividade, e toda sessão tem duração máxima. A última célula do notebook mantém a sessão ocupada por `KEEP_ALIVE_HOURS` e mostra a URL a cada 10 minutos. Para rodar sem uma aba do navegador aberta, use **Save Version → Save & Run All**. A execução salva continua até essa célula terminar ou até o limite do Kaggle, e consome a sua cota semanal de GPU o tempo todo. Os limites do Kaggle mudam, então confira a sua cota na página de configurações do Kaggle.

Confira nos termos de uso do Kaggle se servir uma API a partir de um notebook é permitido no seu caso. O Kaggle pode encerrar sessões que considere abusivas.

## Primeiros tokens lentos

As GPUs gratuitas são lentas comparadas a APIs hospedadas, principalmente com prompts longos. Se o FreeLLMAPI desistir antes de chegar o primeiro token, aumente o tempo limite do provedor personalizado:

```bash
PROVIDER_TIMEOUT_CUSTOM=300000   # 5 minutos até o primeiro byte
```

Veja as [variáveis de ambiente](../../en/env/01-variables.md) para `PROVIDER_TIMEOUT_<PLATFORM>` e `PROVIDER_STREAM_STALL_TIMEOUT_<PLATFORM>`.

## Solução de problemas

### `Nenhuma GPU encontrada`

O acelerador está desligado. Escolha **GPU T4 x2** ou **P100** em **Settings → Accelerator** e reinicie a sessão.

### Respostas muito lentas, ou `ollama ps` mostra `CPU`

O modelo não cabe na memória de vídeo. Escolha um modelo menor ou um `CONTEXT_LENGTH` menor. Veja `/kaggle/tmp/ollama.log`.

### O FreeLLMAPI recebe 401 do provedor personalizado

A chave de API salva no FreeLLMAPI não bate com o `FREELLMAPI_GPU_TOKEN`. Isso costuma acontecer quando o notebook gerou um token de uma sessão só porque o segredo não estava anexado.

### O FreeLLMAPI recebe erros de conexão

A sessão terminou ou a URL do túnel mudou. Reinicie o notebook e atualize a Base URL.
