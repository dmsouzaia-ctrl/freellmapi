[English](../../en/install/03-kaggle.md) · **Português (Brasil)**

# Notebooks do Kaggle

> Experimental e mantido pela comunidade. O FreeLLMAPI roda dentro de uma sessão de notebook do Kaggle e para quando a sessão termina.

Use este guia quando quiser um endpoint `/v1` do FreeLLMAPI dentro de um notebook do Kaggle, por exemplo para rodar avaliações ou jobs em lote contra modelos de planos gratuitos a partir do mesmo kernel. O notebook pronto é o [`examples/kaggle/freellmapi-kaggle-pt-br.ipynb`](../../../examples/kaggle/freellmapi-kaggle-pt-br.ipynb).

Para o caminho inverso, usar a GPU gratuita do Kaggle como provedor de modelos para um FreeLLMAPI que você já roda, veja [GPU do Kaggle como provedor personalizado](../providers/05-kaggle-gpu.md).

O Kaggle não é uma plataforma de hospedagem. As sessões têm duração máxima e param depois de um período de inatividade. Para um endpoint que fique sempre no ar, use o [Docker](../../en/install/01-install.md) em uma máquina que você controla.

## 1. Importe o notebook

No kaggle.com, escolha **Create → New Notebook** e depois **File → Import Notebook**, e envie o arquivo `examples/kaggle/freellmapi-kaggle-pt-br.ipynb`.

No painel lateral do notebook:

- **Settings → Internet: On.** O Kaggle só oferece essa opção em contas verificadas por telefone. O notebook baixa o Node.js, o código-fonte e os pacotes npm, e as requisições aos provedores também precisam de internet.
- **Accelerator: None.** O FreeLLMAPI não usa GPU, então uma sessão de CPU basta.

## 2. Adicione os segredos

Abra **Add-ons → Secrets**, adicione cada segredo e marque a caixa que o anexa a este notebook. O notebook os lê com `kaggle_secrets.UserSecretsClient`. Eles nunca aparecem no código nem na saída do notebook.

| Segredo | Obrigatório | Valor |
| --- | --- | --- |
| `FREELLMAPI_ENCRYPTION_KEY` | sim | 64 caracteres hexadecimais. Gere uma vez com `python -c "import secrets; print(secrets.token_hex(32))"` e guarde. Um banco de dados salvo não pode ser descriptografado sem a mesma chave. |
| `FREELLMAPI_ADMIN_EMAIL` | sim | E-mail da conta do painel. |
| `FREELLMAPI_ADMIN_PASSWORD` | sim | Senha do painel, com pelo menos 8 caracteres. |
| `FREELLMAPI_KEY_<PLATAFORMA>` | pelo menos um | A chave de um provedor, por exemplo `FREELLMAPI_KEY_GROQ`, `FREELLMAPI_KEY_GOOGLE`, `FREELLMAPI_KEY_OPENROUTER`. |
| `FREELLMAPI_LICENSE` | não | Uma chave Premium do freellmapi.co. |

O notebook só procura as plataformas listadas em `PLATFORMS`, na primeira célula de código. Para usar outro provedor, adicione o id da plataforma (como aparece na página **Keys** do painel) a essa lista e crie o segredo correspondente. Plataformas sem segredo são ignoradas.

Os segredos viram uma [configuração declarativa de inicialização](../../en/install/01-install.md#declarative-startup-config). Ela é gravada em `/kaggle/tmp` com permissão `0600`, então nunca faz parte da saída salva. Como a configuração cria a conta de administrador antes de o servidor começar a escutar, a janela de configuração inicial nunca fica aberta.

## 3. Execute

Escolha **Run All**. A primeira execução leva alguns minutos, a maior parte no `npm ci` e no build. Depois o notebook:

1. instala o Node.js 22 em `/kaggle/tmp/node`, sem `sudo`
2. clona e compila o FreeLLMAPI em `/kaggle/tmp/freellmapi`
3. inicia o servidor em `127.0.0.1:3001` com `NODE_ENV=production`
4. faz login, lê a chave de API unificada e define `OPENAI_BASE_URL` e `OPENAI_API_KEY` no kernel

A partir daí, qualquer célula pode usar um cliente OpenAI sem argumentos extras:

```python
from openai import OpenAI

client = OpenAI()  # usa OPENAI_BASE_URL / OPENAI_API_KEY
resp = client.chat.completions.create(
    model="auto",
    messages=[{"role": "user", "content": "Olá"}],
)
print(resp.choices[0].message.content)
```

## Manter os dados entre sessões

O banco de dados é gravado em `/kaggle/working/freellmapi-data/`. O Kaggle só guarda `/kaggle/working` como saída do notebook quando você usa **Save Version** (uma execução salva). Sessões interativas perdem esses dados quando terminam.

Para levar chaves, configurações e estatísticas para uma nova sessão:

1. Antes de salvar, pare o servidor com `server.terminate()` (última célula) para o SQLite gravar tudo corretamente, ou deixe a execução salva terminar.
2. **Save Version → Save & Run All**.
3. Na sessão seguinte, use **Add Input** para anexar a saída dessa versão do notebook.

O notebook encontra `freellmapi-data/freellmapi.db` em `/kaggle/input` e o copia de volta antes de iniciar o servidor. Mantenha o mesmo `FREELLMAPI_ENCRYPTION_KEY`, senão as chaves de provedor restauradas não podem ser descriptografadas.

A saída salva de um notebook público fica visível para qualquer pessoa que veja o notebook. As chaves de provedor no banco estão criptografadas, mas o banco ainda guarda estatísticas e configurações. Mantenha o notebook privado se salvar a saída.

## URL pública (opcional)

Por padrão o servidor escuta só em `127.0.0.1`, então apenas o notebook consegue acessá-lo. Para usar o endpoint de outro lugar, defina `PUBLIC_TUNNEL = True` na primeira célula de código. O notebook então inicia um [túnel rápido da Cloudflare](https://developers.cloudflare.com/cloudflare-one/connections/connect-networks/do-more-with-tunnels/trycloudflare/) e mostra uma URL `https://….trycloudflare.com` para o painel, com a API em `/v1`.

Antes de ativar:

- Qualquer pessoa com a URL chega à página de login do painel. A API `/v1` continua exigindo sua chave unificada. Use uma senha de administrador forte.
- A URL muda a cada sessão, e o túnel para quando a sessão termina.
- Confira nos termos de uso do Kaggle se isso é permitido no seu caso. O Kaggle pode encerrar sessões que atendem tráfego externo.

Com o túnel ativo, o notebook define `TRUST_PROXY=1`, para que o limite de requisições e as estatísticas vejam o endereço real do cliente.

## Solução de problemas

### `O segredo FREELLMAPI_… está faltando`

Ou o segredo não existe, ou não está anexado a este notebook. Em **Add-ons → Secrets**, marque a caixa ao lado dele.

### Downloads falham (`URLError`, `Could not resolve host`)

A internet está desligada. Ligue em **Settings → Internet**. A opção só aparece em contas verificadas por telefone.

### O servidor saiu durante a inicialização

A célula mostra o final de `/kaggle/tmp/freellmapi.log`. Um erro de descriptografia depois de restaurar o banco significa que `FREELLMAPI_ENCRYPTION_KEY` é diferente da chave usada quando o banco foi salvo.

### Toda requisição faz failover ou retorna 503

Verifique se as chaves de provedor são válidas: o log mostra linhas `invalid` do verificador de saúde. Você também pode abrir o painel pelo túnel e olhar a página **Keys**.
