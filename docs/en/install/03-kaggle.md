**English** · [Português (Brasil)](../../pt-br/install/03-kaggle.md)

# Kaggle Notebooks

> Experimental and community-supported. FreeLLMAPI runs inside a Kaggle notebook session and stops when the session ends.

Use this when you want a FreeLLMAPI `/v1` endpoint inside a Kaggle notebook, for example to run evaluations or batch jobs against free-tier models from the same kernel. The ready-made notebook is [`examples/kaggle/freellmapi-kaggle.ipynb`](../../../examples/kaggle/freellmapi-kaggle.ipynb) (Portuguese: [`freellmapi-kaggle-pt-br.ipynb`](../../../examples/kaggle/freellmapi-kaggle-pt-br.ipynb)).

To go the other way and use Kaggle's free GPU as a model provider for a FreeLLMAPI you already run, see [Kaggle GPU as a custom provider](../providers/05-kaggle-gpu.md).

Kaggle is not a hosting platform. Sessions have a maximum length and stop after a period of inactivity. For an endpoint that stays up, use [Docker](01-install.md) on a machine you control.

## 1. Import the notebook

On kaggle.com choose **Create → New Notebook**, then **File → Import Notebook** and upload `examples/kaggle/freellmapi-kaggle.ipynb`.

In the notebook's side panel:

- **Settings → Internet: On.** Kaggle only allows this on phone-verified accounts. The notebook downloads Node.js, the source code and npm packages, and provider requests need it too.
- **Accelerator: None.** FreeLLMAPI does not use a GPU, so a CPU session is enough.

## 2. Add secrets

Open **Add-ons → Secrets**, add each secret, and tick the box that attaches it to this notebook. The notebook reads them with `kaggle_secrets.UserSecretsClient`. They never appear in the notebook source or output.

| Secret | Required | Value |
| --- | --- | --- |
| `FREELLMAPI_ENCRYPTION_KEY` | yes | 64 hex characters. Generate it once with `python -c "import secrets; print(secrets.token_hex(32))"` and keep it. A saved database cannot be decrypted without the same key. |
| `FREELLMAPI_ADMIN_EMAIL` | yes | Email for the dashboard account. |
| `FREELLMAPI_ADMIN_PASSWORD` | yes | Dashboard password, at least 8 characters. |
| `FREELLMAPI_KEY_<PLATFORM>` | at least one | A provider key, e.g. `FREELLMAPI_KEY_GROQ`, `FREELLMAPI_KEY_GOOGLE`, `FREELLMAPI_KEY_OPENROUTER`. |
| `FREELLMAPI_LICENSE` | no | A freellmapi.co Premium key. |

The notebook only looks for the platforms listed in `PLATFORMS` in its first code cell. To use another provider, add its platform id (as it appears on the dashboard's **Keys** page) to that list and add a matching secret. A secret with no key is skipped.

The secrets become a [declarative startup config](01-install.md#declarative-startup-config). It is written to `/kaggle/tmp` with `0600` permissions, so it is never part of the saved output. Because the config creates the admin account before the server starts listening, the first-run setup window never opens.

## 3. Run

Choose **Run All**. The first run takes a few minutes, most of it spent on `npm ci` and the build. The notebook then:

1. installs Node.js 22 into `/kaggle/tmp/node`, with no `sudo`
2. clones and builds FreeLLMAPI in `/kaggle/tmp/freellmapi`
3. starts the server on `127.0.0.1:3001` with `NODE_ENV=production`
4. signs in, reads the unified API key, and sets `OPENAI_BASE_URL` and `OPENAI_API_KEY` in the kernel

Any later cell can then use an OpenAI client with no extra arguments:

```python
from openai import OpenAI

client = OpenAI()  # picks up OPENAI_BASE_URL / OPENAI_API_KEY
resp = client.chat.completions.create(
    model="auto",
    messages=[{"role": "user", "content": "Hello"}],
)
print(resp.choices[0].message.content)
```

## Keeping data between sessions

The database is written to `/kaggle/working/freellmapi-data/`. Kaggle keeps `/kaggle/working` as notebook output only when you **Save Version** (a committed run). Interactive sessions lose it when they end.

To carry keys, settings and analytics over to a new session:

1. Before saving, stop the server with `server.terminate()` (last cell) so SQLite flushes cleanly, or let the committed run finish.
2. **Save Version → Save & Run All**.
3. In the next session, use **Add Input** to attach that notebook version's output.

The notebook finds `freellmapi-data/freellmapi.db` under `/kaggle/input` and copies it back before the server starts. Keep `FREELLMAPI_ENCRYPTION_KEY` the same, or the restored provider keys cannot be decrypted.

Output saved in a public notebook is visible to anyone who can see the notebook. The provider keys in the database are encrypted, but the database still holds analytics and settings. Keep the notebook private if you save its output.

## Public URL (optional)

By default the server listens only on `127.0.0.1`, so only the notebook can reach it. To use the endpoint from somewhere else, set `PUBLIC_TUNNEL = True` in the first code cell. The notebook then starts a [Cloudflare quick tunnel](https://developers.cloudflare.com/cloudflare-one/connections/connect-networks/do-more-with-tunnels/trycloudflare/) and prints a `https://….trycloudflare.com` URL for the dashboard, with the API at `/v1`.

Before you turn this on:

- Anyone who has the URL can reach the dashboard login page. The `/v1` API still needs your unified key. Use a strong admin password.
- The URL changes every session, and the tunnel stops when the session ends.
- Check Kaggle's terms of use for whether this is allowed for your use case. Kaggle may stop sessions that serve external traffic.

The notebook sets `TRUST_PROXY=1` when the tunnel is on, so rate limiting and analytics see the real client address.

## Troubleshooting

### `Secret FREELLMAPI_… is missing`

Either the secret does not exist, or it is not attached to this notebook. In **Add-ons → Secrets**, tick the checkbox next to it.

### Downloads fail (`URLError`, `Could not resolve host`)

Internet is off. Turn it on under **Settings → Internet**. The option is only offered on phone-verified accounts.

### Server exited during startup

The cell prints the tail of `/kaggle/tmp/freellmapi.log`. A decryption error after a restore means `FREELLMAPI_ENCRYPTION_KEY` differs from the key used when the database was saved.

### Every request fails over or returns 503

Check that the provider keys are valid: the log shows `invalid` lines from the health checker. You can also open the dashboard through the tunnel and look at the **Keys** page.
