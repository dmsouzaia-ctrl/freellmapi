// Abre (ou traz para frente) a janela de chat quando o ícone da extensão é clicado.
// A janela é do tipo "popup": tem bordas próprias e pode ser redimensionada livremente.
// O tamanho e a posição ficam salvos para a próxima vez.

const CHAT_URL = chrome.runtime.getURL("chat.html");
const DEFAULT_BOUNDS = { width: 460, height: 700 };

// O Ollama recusa requisições cujo cabeçalho Origin não está liberado (erro 403).
// Esta regra remove o Origin apenas das requisições feitas pela própria extensão
// para o Ollama local, então funciona mesmo se o Ollama já estiver rodando sem
// OLLAMA_ORIGINS configurado. Páginas da web não são afetadas.
async function setupOriginRule() {
  await chrome.declarativeNetRequest.updateDynamicRules({
    removeRuleIds: [1],
    addRules: [
      {
        id: 1,
        priority: 1,
        action: {
          type: "modifyHeaders",
          requestHeaders: [{ header: "origin", operation: "remove" }],
        },
        condition: {
          regexFilter: "^http://(localhost|127\\.0\\.0\\.1):11434/",
          initiatorDomains: [chrome.runtime.id],
          resourceTypes: ["xmlhttprequest", "other"],
        },
      },
    ],
  });
}

chrome.runtime.onInstalled.addListener(setupOriginRule);
chrome.runtime.onStartup.addListener(setupOriginRule);

async function findChatWindow() {
  const { chatWindowId } = await chrome.storage.session.get("chatWindowId");
  if (chatWindowId == null) return null;
  try {
    return await chrome.windows.get(chatWindowId);
  } catch {
    return null;
  }
}

chrome.action.onClicked.addListener(async () => {
  const existing = await findChatWindow();
  if (existing) {
    await chrome.windows.update(existing.id, { focused: true, state: "normal" });
    return;
  }
  const { chatBounds } = await chrome.storage.local.get("chatBounds");
  const bounds = { ...DEFAULT_BOUNDS, ...(chatBounds || {}) };
  const win = await chrome.windows.create({
    url: CHAT_URL,
    type: "popup",
    focused: true,
    ...bounds,
  });
  await chrome.storage.session.set({ chatWindowId: win.id });
});

// Guarda tamanho e posição sempre que a janela é redimensionada ou movida.
chrome.windows.onBoundsChanged.addListener(async (win) => {
  const { chatWindowId } = await chrome.storage.session.get("chatWindowId");
  if (win.id !== chatWindowId) return;
  const { left, top, width, height } = win;
  await chrome.storage.local.set({ chatBounds: { left, top, width, height } });
});

chrome.windows.onRemoved.addListener(async (id) => {
  const { chatWindowId } = await chrome.storage.session.get("chatWindowId");
  if (id === chatWindowId) await chrome.storage.session.remove("chatWindowId");
});
