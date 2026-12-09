# Chat MedGemma (Ollama) — extensão para Chrome

Uma janela de chat redimensionável para conversar com o MedGemma (ou qualquer outro
modelo do Ollama) rodando no seu computador. Ao abrir a janela, a extensão liga o
servidor do Ollama sozinha.

## O que tem aqui

```
extensao/   a extensão do Chrome (carregar como "sem compactação")
host/       pequeno programa que liga o Ollama quando a janela abre
```

## Instalação (uma vez só)

**1. Ollama**: instale em <https://ollama.com>.

**2. Python 3**: necessário para o ajudante que liga o servidor.
- Mac: rode `xcode-select --install` no Terminal (ou instale em python.org).
- Windows: instale em <https://www.python.org/downloads/> e marque **"Add python.exe to PATH"**.
- Linux: normalmente já vem instalado.

**3. Extensão**
1. Abra `chrome://extensions`.
2. Ligue o **Modo do desenvolvedor** (canto superior direito).
3. Clique em **Carregar sem compactação** e escolha a pasta `extensao`.
4. Fixe o ícone na barra (ícone de quebra-cabeça → alfinete).

**4. Ajudante que liga o Ollama**
- Mac/Linux: no Terminal, rode `bash caminho/para/host/instalar.sh`.
- Windows: dê dois cliques em `host\instalar.bat`.

Não mova a pasta `host` depois de instalar. Se mover, rode o instalador de novo.

## Uso

- Clique no ícone da extensão: abre a janela de chat. Arraste as bordas para redimensionar;
  o tamanho e a posição ficam salvos.
- Se o MedGemma ainda não estiver baixado, a janela mostra o botão **Baixar agora** (~2,5 GB).
- **Enter** envia, **Shift+Enter** quebra linha, **Parar** interrompe a resposta.
- Menu **⋯**: mostrar o raciocínio do modelo, ligar o servidor de novo, limpar a conversa.
- A conversa fica salva entre aberturas da janela.

O MedGemma às vezes "pensa" em inglês antes de responder. A extensão esconde esse
raciocínio num bloco recolhível e mostra só a resposta. A separação é feita por
heurística; se falhar, a resposta inteira aparece.

## Problemas comuns

| Mensagem | Solução |
|---|---|
| "O ajudante (host nativo) não está instalado" | Rode o instalador do passo 4 e reabra a janela. |
| "Ollama não encontrado" | Instale o Ollama e rode o instalador de novo (ele grava o caminho em `host/config.json`). |
| "O Ollama não respondeu em 30 s" | Veja o log em `host/ollama-serve.log`. |

O servidor do Ollama continua ligado depois que você fecha a janela. Para desligar,
use o ícone do Ollama na barra do sistema ou feche o processo `ollama`.

## Privacidade

Tudo roda no seu computador. A extensão só acessa `http://127.0.0.1:11434` (o Ollama
local) e não envia nada para a internet. As respostas são geradas por IA e não
substituem avaliação médica.
