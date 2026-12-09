// Janela de chat: liga o servidor do Ollama ao abrir (via host nativo) e conversa
// com o modelo pela API local http://127.0.0.1:11434.

const OLLAMA = "http://127.0.0.1:11434";
const HOST_NAME = "com.chat_ollama.launcher";
const DEFAULT_MODEL = "hf.co/gguf-org/medgemma-1.5-4b-it-gguf:Q4_0";

const $ = (id) => document.getElementById(id);
const els = {
  model: $("model"), status: $("status"), statusText: $("status-text"),
  banner: $("banner"), messages: $("messages"), empty: $("empty"),
  input: $("input"), send: $("send"), stop: $("stop"),
  menuBtn: $("menu-btn"), menu: $("menu"), showThinking: $("show-thinking"),
  restart: $("restart"), clear: $("clear"),
};

let history = [];          // [{role, content, thinking?}]
let controller = null;     // AbortController da resposta em andamento
let serverOk = false;

// ---------- Estado e utilidades ----------

function setStatus(kind, text) {
  els.status.className = "status " + kind;
  els.statusText.textContent = text;
  serverOk = kind === "ok";
  updateSendState();
}

function showBanner(html, kind = "") {
  els.banner.className = "banner " + kind;
  els.banner.innerHTML = html;
  els.banner.hidden = false;
}
function hideBanner() { els.banner.hidden = true; }

function updateSendState() {
  els.send.disabled = !serverOk || !els.model.value || controller !== null;
}

async function saveState() {
  await chrome.storage.local.set({
    history, model: els.model.value, showThinking: els.showThinking.checked,
  });
}

function escapeHtml(s) {
  return s.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

// Markdown simples: negrito, itálico, código, listas e parágrafos.
function renderMarkdown(text) {
  const lines = escapeHtml(text.trim()).split("\n");
  let html = "", list = null, para = [];
  const inline = (s) => s
    .replace(/`([^`]+)`/g, "<code>$1</code>")
    .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
    .replace(/(^|[^*])\*([^*\s][^*]*)\*/g, "$1<em>$2</em>");
  const flushPara = () => { if (para.length) { html += "<p>" + para.map(inline).join("<br>") + "</p>"; para = []; } };
  const closeList = () => { if (list) { html += `</${list}>`; list = null; } };
  for (const line of lines) {
    const ul = line.match(/^\s*[-*•]\s+(.*)/);
    const ol = line.match(/^\s*\d+[.)]\s+(.*)/);
    if (ul || ol) {
      flushPara();
      const tag = ul ? "ul" : "ol";
      if (list !== tag) { closeList(); html += `<${tag}>`; list = tag; }
      html += "<li>" + inline((ul || ol)[1]) + "</li>";
    } else if (!line.trim()) {
      flushPara(); closeList();
    } else {
      closeList(); para.push(line);
    }
  }
  flushPara(); closeList();
  return html;
}

// O MedGemma às vezes "pensa" em inglês antes de responder: a saída começa com
// "thought\n" e o marcador que separa raciocínio e resposta não chega pela API.
// Na prática a resposta começa colada ao fim do raciocínio ("...requirements.Os sinais"),
// então procuramos a última pontuação seguida diretamente de letra maiúscula.
function splitThinking(text) {
  if (!/^\s*thought\s*\n/i.test(text)) return { thinking: "", answer: text };
  const body = text.replace(/^\s*thought\s*\n/i, "");
  const re = /[.!?)\]"”](?=[A-ZÀ-ÖØ-Ý¿¡])/g;
  let last = -1, m;
  while ((m = re.exec(body))) last = m.index + 1;
  if (last === -1) return { thinking: body, answer: "", unsplit: true };
  return { thinking: body.slice(0, last).trim(), answer: body.slice(last).trim() };
}

// ---------- Mensagens na tela ----------

function addMessage(role, content, opts = {}) {
  els.empty.hidden = true;
  const div = document.createElement("div");
  div.className = "msg " + (role === "user" ? "user" : "bot");
  if (role === "user") {
    div.textContent = content;
  } else {
    fillBotMessage(div, content, opts);
  }
  els.messages.appendChild(div);
  scrollToBottom();
  return div;
}

function fillBotMessage(div, raw, { streaming = false, meta = "" } = {}) {
  const { thinking, answer, unsplit } = splitThinking(raw);
  let html = "";
  if (thinking) {
    html += `<details class="thinking"${streaming && !answer ? " open" : ""}><summary>Raciocínio do modelo (inglês)</summary><div class="think-text">${escapeHtml(thinking)}</div></details>`;
  }
  if (answer) {
    html += `<div class="answer${streaming ? " typing" : ""}">${renderMarkdown(answer)}</div>`;
  } else if (streaming) {
    const label = thinking ? "Pensando…" : "Gerando resposta…";
    html += `<div class="waiting typing">${label}</div>`;
  } else if (unsplit) {
    // Não deu para separar: mostra tudo como resposta.
    html = `<div class="answer">${renderMarkdown(thinking)}</div>`;
  }
  if (meta) html += `<div class="meta">${escapeHtml(meta)}</div>`;
  div.innerHTML = html;
}

function scrollToBottom() {
  const m = els.messages;
  if (m.scrollHeight - m.scrollTop - m.clientHeight < 160) m.scrollTop = m.scrollHeight;
}

function renderHistory() {
  els.messages.querySelectorAll(".msg").forEach((n) => n.remove());
  els.empty.hidden = history.length > 0;
  for (const h of history) addMessage(h.role, h.content, { meta: h.meta || "" });
  els.messages.scrollTop = els.messages.scrollHeight;
}

// ---------- Servidor do Ollama ----------

async function ollamaUp() {
  try {
    const r = await fetch(OLLAMA + "/api/version", { cache: "no-store" });
    return r.ok ? (await r.json()).version : null;
  } catch {
    return null;
  }
}

function callNativeHost(message) {
  return new Promise((resolve) => {
    try {
      chrome.runtime.sendNativeMessage(HOST_NAME, message, (resp) => {
        if (chrome.runtime.lastError) resolve({ ok: false, hostMissing: true, error: chrome.runtime.lastError.message });
        else resolve(resp || { ok: false, error: "Sem resposta do host" });
      });
    } catch (e) {
      resolve({ ok: false, hostMissing: true, error: String(e) });
    }
  });
}

async function ensureServer() {
  setStatus("", "Ligando servidor…");
  hideBanner();
  let version = await ollamaUp();
  if (!version) {
    const resp = await callNativeHost({ cmd: "ensure" });
    if (resp.ok) {
      version = resp.version || (await ollamaUp());
    } else if (resp.hostMissing) {
      showBanner(
        "<b>Não consegui ligar o Ollama automaticamente.</b><br>" +
        "O ajudante (host nativo) não está instalado. Rode o instalador da pasta <code>host</code> " +
        "(<code>instalar.sh</code> no Mac/Linux ou <code>instalar.bat</code> no Windows) e reabra esta janela. " +
        "Enquanto isso, você pode ligar manualmente com <code>ollama serve</code>." +
        "<br><button id='retry'>Tentar de novo</button>", "err");
      $("retry").onclick = ensureServer;
    } else {
      showBanner("<b>Erro ao ligar o Ollama:</b> " + escapeHtml(resp.error || "desconhecido") +
        "<br><button id='retry'>Tentar de novo</button>", "err");
      $("retry").onclick = ensureServer;
    }
  }
  if (!version) { setStatus("err", "Servidor desligado"); return; }
  setStatus("ok", "Ollama " + version);
  await loadModels();
}

async function loadModels() {
  const { model: saved } = await chrome.storage.local.get("model");
  let names = [];
  try {
    const r = await fetch(OLLAMA + "/api/tags");
    names = ((await r.json()).models || []).map((m) => m.name);
  } catch { /* segue com lista vazia */ }

  const wanted = saved || DEFAULT_MODEL;
  els.model.innerHTML = "";
  for (const n of names) {
    const opt = new Option(n.replace(/^hf\.co\/[^/]+\//, ""), n);
    opt.title = n;
    els.model.add(opt);
  }
  if (names.includes(wanted)) {
    els.model.value = wanted;
  } else if (!names.includes(DEFAULT_MODEL)) {
    offerPull(DEFAULT_MODEL);
    if (names.length) els.model.value = names[0];
  }
  updateSendState();
}

function offerPull(name) {
  showBanner(
    `O modelo <code>${escapeHtml(name)}</code> ainda não foi baixado (cerca de 2,5 GB).` +
    `<br><button id="pull">Baixar agora</button>` +
    `<div class="progress" hidden><div></div></div><div id="pull-text"></div>`);
  $("pull").onclick = () => pullModel(name);
}

async function pullModel(name) {
  const btn = $("pull"), bar = els.banner.querySelector(".progress"), txt = $("pull-text");
  btn.disabled = true; bar.hidden = false;
  try {
    const r = await fetch(OLLAMA + "/api/pull", { method: "POST", body: JSON.stringify({ model: name }) });
    await readNdjson(r, (d) => {
      if (d.error) throw new Error(d.error);
      if (d.total) {
        const pct = Math.floor((d.completed || 0) / d.total * 100);
        bar.firstElementChild.style.width = pct + "%";
        txt.textContent = `${d.status} — ${pct}%`;
      } else {
        txt.textContent = d.status || "";
      }
    });
    hideBanner();
    await chrome.storage.local.set({ model: name });
    await loadModels();
  } catch (e) {
    txt.textContent = "Falhou: " + e.message;
    btn.disabled = false;
  }
}

async function readNdjson(response, onObj) {
  if (!response.ok) {
    let msg = `HTTP ${response.status}`;
    try { msg += ": " + (await response.json()).error; } catch { /* sem corpo */ }
    throw new Error(msg);
  }
  const reader = response.body.getReader();
  const dec = new TextDecoder();
  let buf = "";
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    buf += dec.decode(value, { stream: true });
    let i;
    while ((i = buf.indexOf("\n")) >= 0) {
      const line = buf.slice(0, i).trim();
      buf = buf.slice(i + 1);
      if (line) onObj(JSON.parse(line));
    }
  }
  if (buf.trim()) onObj(JSON.parse(buf));
}

// ---------- Envio de perguntas ----------

async function send() {
  const text = els.input.value.trim();
  if (!text || !serverOk || controller) return;
  els.input.value = "";
  autoGrow();

  history.push({ role: "user", content: text });
  addMessage("user", text);
  const botDiv = addMessage("assistant", "", { streaming: true });

  controller = new AbortController();
  els.send.hidden = true; els.stop.hidden = false; updateSendState();

  let raw = "", meta = "";
  const started = performance.now();
  try {
    const r = await fetch(OLLAMA + "/api/chat", {
      method: "POST",
      signal: controller.signal,
      body: JSON.stringify({
        model: els.model.value,
        stream: true,
        messages: history.map(({ role, content }) => ({ role, content })),
      }),
    });
    await readNdjson(r, (d) => {
      if (d.error) throw new Error(d.error);
      if (d.message?.content) {
        raw += d.message.content;
        fillBotMessage(botDiv, raw, { streaming: true });
        scrollToBottom();
      }
      if (d.done && d.eval_count && d.eval_duration) {
        meta = `${(d.eval_count / (d.eval_duration / 1e9)).toFixed(1)} tokens/s · ${((performance.now() - started) / 1000).toFixed(0)} s`;
      }
    });
  } catch (e) {
    if (e.name === "AbortError") {
      meta = "Interrompido";
    } else {
      botDiv.classList.add("error");
      botDiv.textContent = "Erro: " + e.message;
      history.pop();
      if (!(await ollamaUp())) setStatus("err", "Servidor desligado");
      finish();
      return;
    }
  }

  // Guarda só a resposta final no histórico, sem o raciocínio.
  const { answer, thinking, unsplit } = splitThinking(raw);
  const finalText = unsplit ? thinking : answer;
  fillBotMessage(botDiv, raw, { meta });
  if (finalText) history.push({ role: "assistant", content: finalText, meta });
  else history.pop();
  finish();

  function finish() {
    controller = null;
    els.send.hidden = false; els.stop.hidden = true;
    updateSendState();
    saveState();
    els.input.focus();
  }
}

function autoGrow() {
  els.input.style.height = "auto";
  els.input.style.height = Math.min(els.input.scrollHeight, window.innerHeight * 0.4) + "px";
}

// ---------- Eventos ----------

els.send.onclick = send;
els.stop.onclick = () => controller?.abort();
els.input.addEventListener("input", autoGrow);
els.input.addEventListener("keydown", (e) => {
  if (e.key === "Enter" && !e.shiftKey && !e.isComposing) { e.preventDefault(); send(); }
});
els.model.onchange = () => { saveState(); updateSendState(); };
els.menuBtn.onclick = (e) => { e.stopPropagation(); els.menu.hidden = !els.menu.hidden; };
document.addEventListener("click", (e) => { if (!els.menu.contains(e.target)) els.menu.hidden = true; });
els.showThinking.onchange = () => {
  document.body.classList.toggle("show-thinking", els.showThinking.checked);
  saveState();
};
els.restart.onclick = () => { els.menu.hidden = true; ensureServer(); };
els.clear.onclick = () => {
  els.menu.hidden = true;
  controller?.abort();
  history = [];
  renderHistory();
  saveState();
};

// ---------- Início ----------

(async () => {
  const saved = await chrome.storage.local.get(["history", "showThinking"]);
  history = saved.history || [];
  els.showThinking.checked = !!saved.showThinking;
  document.body.classList.toggle("show-thinking", els.showThinking.checked);
  renderHistory();
  els.input.focus();
  await ensureServer();
})();
