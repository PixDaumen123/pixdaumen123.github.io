// MYLOFT – KI-Support-Chat (Frontend). Antworten kommen von der Edge Function myloft-chat.
(() => {
  const C = window.MYLOFT || {};
  if (!C.chatApi) return;
  const wa = C.whatsapp ? `https://wa.me/${C.whatsapp}` : C.instagram;
  const KEY = "myloft-chat";
  let msgs = [];
  try { msgs = JSON.parse(sessionStorage.getItem(KEY) || "[]"); } catch {}

  const el = (t, cls, txt) => { const e = document.createElement(t); if (cls) e.className = cls; if (txt != null) e.textContent = txt; return e; };
  const btn = el("button", "chat-fab", "Fragen? Chat");
  btn.type = "button"; btn.setAttribute("aria-expanded", "false"); btn.setAttribute("aria-controls", "chatPanel");
  const panel = el("section", "chat"); panel.id = "chatPanel"; panel.setAttribute("aria-label", "Support-Chat"); panel.hidden = true;
  panel.innerHTML = `
    <header class="chat__hd"><div><b>MYLOFT Support</b><span>Antwortet sofort, rund um die Uhr</span></div>
      <button type="button" class="chat__x" aria-label="Chat schließen">Schließen</button></header>
    <div class="chat__log" role="log" aria-live="polite"></div>
    <div class="chat__chips"></div>
    <form class="chat__f"><label class="sr" for="chatIn">Deine Frage</label>
      <textarea id="chatIn" rows="1" maxlength="1000" placeholder="Deine Frage ..." required></textarea>
      <button type="submit" class="chat__send">Senden</button></form>
    <p class="chat__ft">Automatische Antworten per KI, ohne Gewähr. Persönlich: <a href="${wa}" target="_blank" rel="noopener">WhatsApp</a>. Bitte keine persönlichen Daten eingeben. <a href="datenschutz.html" target="_blank">Datenschutz</a></p>`;
  document.body.append(btn, panel);
  document.querySelectorAll(".wa.js-wa").forEach((a) => a.remove()); // schwebenden WhatsApp-Button durch Chat ersetzen

  const log = panel.querySelector(".chat__log"), form = panel.querySelector("form"), input = panel.querySelector("textarea"), chips = panel.querySelector(".chat__chips");
  const add = (role, text) => {
    const b = el("div", `chat__m chat__m--${role}`, text);
    log.append(b); log.scrollTop = log.scrollHeight; return b;
  };
  const render = () => {
    log.innerHTML = "";
    add("assistant", "Hallo, ich bin der Support des MYLOFT Studio. Frag mich zu Preisen, Buchung, Zugang oder Stornierung.");
    msgs.forEach((m) => add(m.role, m.content));
    chips.hidden = msgs.length > 0;
  };
  ["Was kostet ein Slot?", "Wie bekomme ich den Türcode?", "Kann ich stornieren?"].forEach((q) => {
    const c = el("button", "chat__chip", q); c.type = "button";
    c.addEventListener("click", () => send(q)); chips.append(c);
  });
  render();

  const toggle = (open) => {
    panel.hidden = !open; btn.setAttribute("aria-expanded", String(open)); btn.classList.toggle("is-open", open);
    if (open) { input.focus(); log.scrollTop = log.scrollHeight; }
  };
  btn.addEventListener("click", () => toggle(panel.hidden));
  panel.querySelector(".chat__x").addEventListener("click", () => toggle(false));
  document.addEventListener("keydown", (e) => { if (e.key === "Escape" && !panel.hidden) toggle(false); });
  document.querySelectorAll(".js-chat").forEach((a) => a.addEventListener("click", (e) => { e.preventDefault(); toggle(true); }));

  let busy = false;
  async function send(q) {
    q = (q || "").trim();
    if (!q || busy) return;
    busy = true; chips.hidden = true;
    msgs.push({ role: "user", content: q }); add("user", q);
    input.value = ""; input.style.height = "";
    const wait = add("assistant", "Schreibt ..."); wait.classList.add("is-wait");
    let reply;
    try {
      const r = await fetch(C.chatApi, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ messages: msgs.slice(-12) }) });
      reply = (await r.json()).reply;
    } catch {}
    reply = reply || "Der Chat ist gerade nicht erreichbar. Schreib uns gern per WhatsApp.";
    wait.remove(); add("assistant", reply);
    msgs.push({ role: "assistant", content: reply });
    msgs = msgs.slice(-20);
    sessionStorage.setItem(KEY, JSON.stringify(msgs));
    busy = false; input.focus();
  }
  form.addEventListener("submit", (e) => { e.preventDefault(); send(input.value); });
  input.addEventListener("keydown", (e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); send(input.value); } });
  input.addEventListener("input", () => { input.style.height = ""; input.style.height = Math.min(input.scrollHeight, 120) + "px"; });
})();
