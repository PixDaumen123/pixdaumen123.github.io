(() => {
  const API = window.MYLOFT.api;
  const $ = (s) => document.querySelector(s);
  const TZ = "Europe/Berlin";
  const state = { cfg: null, date: null, pkg: "4h", start: null, avail: null };
  const P = () => state.cfg.packages.find((p) => p.key === state.pkg) || state.cfg.packages[0];
  const fmt = (d, o) => new Intl.DateTimeFormat("de-DE", { timeZone: TZ, ...o }).format(d);
  const eur = (c) => (c / 100).toLocaleString("de-DE", { style: "currency", currency: "EUR" });
  const hm = (m) => `${String(Math.floor(m / 60) % 24).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}`;
  const msg = (t, type = "err") => { const el = $("#bkMsg"); el.textContent = t; el.className = `msg show ${type}`; };
  const clearMsg = () => ($("#bkMsg").className = "msg");

  async function api(action, opts = {}) {
    const r = opts.body
      ? await fetch(API, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ action, ...opts.body }) })
      : await fetch(`${API}?action=${action}${opts.q ? "&" + opts.q : ""}`);
    const d = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(d.error || "Verbindungsfehler");
    return d;
  }

  // Monatskalender
  const isoOf = (d) => new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(d);
  let viewMonth = null; // "YYYY-MM"
  function renderDays() {
    const box = $("#days");
    const today = isoOf(new Date());
    const last = isoOf(new Date(Date.now() + state.cfg.horizon_days * 86400e3));
    if (!viewMonth) viewMonth = (state.date || today).slice(0, 7);
    const [y, m] = viewMonth.split("-").map(Number);
    const first = new Date(Date.UTC(y, m - 1, 1, 12));
    const days = new Date(Date.UTC(y, m, 0, 12)).getUTCDate();
    const lead = (first.getUTCDay() + 6) % 7; // Montag zuerst
    const title = new Intl.DateTimeFormat("de-DE", { month: "long", year: "numeric", timeZone: "UTC" }).format(first);
    const canPrev = viewMonth > today.slice(0, 7), canNext = viewMonth < last.slice(0, 7);
    let h = `<div class="cal__hd"><button type="button" class="cal__nav" data-mv="-1" ${canPrev ? "" : "disabled"} aria-label="Vorheriger Monat">Zurück</button><b>${title}</b><button type="button" class="cal__nav" data-mv="1" ${canNext ? "" : "disabled"} aria-label="Nächster Monat">Weiter</button></div><div class="cal__grid">`;
    h += ["Mo", "Di", "Mi", "Do", "Fr", "Sa", "So"].map((d) => `<span class="cal__wd">${d}</span>`).join("");
    for (let i = 0; i < lead; i++) h += "<span></span>";
    for (let d = 1; d <= days; d++) {
      const iso = `${viewMonth}-${String(d).padStart(2, "0")}`;
      const off = iso < today || iso > last;
      h += `<button type="button" class="day${iso === state.date ? " on" : ""}${iso === today ? " today" : ""}" data-date="${iso}" ${off ? "disabled" : ""}>${d}</button>`;
    }
    box.innerHTML = h + "</div>";
    box.querySelectorAll(".day:not([disabled])").forEach((b) => b.onclick = () => selectDate(b.dataset.date));
    box.querySelectorAll(".cal__nav").forEach((b) => b.onclick = () => {
      const t = new Date(Date.UTC(y, m - 1 + Number(b.dataset.mv), 1, 12));
      viewMonth = `${t.getUTCFullYear()}-${String(t.getUTCMonth() + 1).padStart(2, "0")}`; renderDays();
    });
  }
  function renderDurs() {
    const box = $("#durs"); box.innerHTML = "";
    if (!state.cfg.packages.some((p) => p.key === state.pkg)) state.pkg = state.cfg.packages[0].key;
    state.cfg.packages.forEach((p) => {
      const b = document.createElement("button");
      b.type = "button"; b.className = "chip" + (p.key === state.pkg ? " on" : "");
      b.innerHTML = `${p.label}<small>${eur(p.price_cents).replace(",00", "")}</small>`;
      b.onclick = () => selectPkg(p.key);
      box.appendChild(b);
    });
  }
  function selectPkg(key) { state.pkg = key; state.start = null; renderDurs(); renderTimes(); summary(); }
  async function selectDate(iso) {
    state.date = iso; state.start = null; clearMsg();
    viewMonth = iso.slice(0, 7); renderDays();
    $("#times").innerHTML = '<p class="empty">Lade freie Zeiten …</p>';
    try { state.avail = await api("availability", { q: "date=" + iso }); renderTimes(); }
    catch (e) { $("#times").innerHTML = `<p class="empty">${e.message}</p>`; }
    summary();
  }
  function renderTimes() {
    const box = $("#times");
    if (!state.avail) return;
    box.innerHTML = "";
    const { open_hour, close_hour } = state.cfg;
    const dur = P().minutes, full = P().full_day;
    const openFrom = new Date(state.avail.open_from).getTime();
    const earliest = new Date(state.avail.earliest).getTime();
    const busy = state.avail.busy.map((b) => [new Date(b.starts_at).getTime(), new Date(b.ends_at).getTime()]);
    let count = 0;
    for (let m = open_hour * 60; m + dur <= close_hour * 60; m += full ? 9999 : 30) {
      const s = openFrom + (m - open_hour * 60) * 60e3, e = s + dur * 60e3;
      const free = s >= earliest && !busy.some(([bs, be]) => s < be && e > bs);
      const b = document.createElement("button");
      b.type = "button"; b.className = "time" + (state.start === m ? " on" : ""); b.textContent = full ? `${hm(m)} bis ${hm(m + dur)} Uhr` : hm(m);
      if (full) b.style.gridColumn = "1 / -1";
      if (!free) b.disabled = true; else count++;
      b.onclick = () => { state.start = m; renderTimes(); summary(); };
      box.appendChild(b);
    }
    if (!count) box.innerHTML = full ? '<p class="empty">Ganztägig ist an diesem Tag leider nicht mehr frei.</p>' : '<p class="empty">An diesem Tag ist für dieses Paket leider nichts mehr frei.</p>';
    else if (full && state.start == null) { state.start = open_hour * 60; renderTimes(); summary(); }
  }
  function summary() {
        $("#s-date").textContent = state.date ? fmt(new Date(state.date + "T12:00:00Z"), { weekday: "short", day: "2-digit", month: "long" }) : "noch offen";
    $("#s-time").textContent = state.start != null ? `${hm(state.start)} bis ${hm(state.start + P().minutes)} Uhr` : "noch offen";
    $("#s-dur").textContent = P().label;
    $("#s-total").textContent = eur(P().price_cents);
  }
  function validate() {
    const f = $("#bkForm");
    if (!state.date || state.start == null) return "Bitte wähle Datum und Startzeit.";
    if (!f.name.value.trim()) return "Bitte gib deinen Namen an.";
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(f.email.value.trim())) return "Bitte gib eine gültige E-Mail an.";
    if (!$("#c-terms").checked || !$("#c-nowd").checked) return "Bitte bestätige AGB und den Hinweis zum Widerrufsrecht.";
    return null;
  }
  function payload() {
    const f = $("#bkForm");
    return {
      date: state.date, start_min: state.start, package_key: state.pkg,
      name: f.name.value.trim(), email: f.email.value.trim(), phone: f.phone.value.trim(),
      persons: f.persons.value, purpose: f.purpose.value, note: f.note.value.trim(), address: f.address.value.trim(),
      accepted_terms: $("#c-terms").checked, accepted_no_withdrawal: $("#c-nowd").checked,
    };
  }
  function loadPayPal(clientId) {
    return new Promise((res, rej) => {
      const s = document.createElement("script");
      s.src = `https://www.paypal.com/sdk/js?client-id=${encodeURIComponent(clientId)}&currency=EUR&intent=capture&locale=de_DE&components=buttons&disable-funding=paylater`;
      s.onload = res; s.onerror = () => rej(new Error("PayPal konnte nicht geladen werden."));
      document.head.appendChild(s);
    });
  }
  async function setupPayPal() {
    if (!state.cfg.paypal_client_id) {
      $("#paypal").innerHTML = '<button class="btn btn--dark" disabled style="width:100%;justify-content:center">Online-Zahlung folgt in Kürze</button>';
      $("#payHint").textContent = "Die PayPal-Zahlung wird gerade eingerichtet. Bis dahin erreichst du uns per WhatsApp oder Instagram.";
      return;
    }
    await loadPayPal(state.cfg.paypal_client_id);
    paypal.Buttons({
      style: { layout: "vertical", color: "black", shape: "pill", label: "pay", height: 48 },
      onClick: (_d, actions) => { const v = validate(); if (v) { msg(v); return actions.reject(); } clearMsg(); return actions.resolve(); },
      createOrder: async () => { try { return (await api("create", { body: payload() })).orderID; } catch (e) { msg(e.message); if (state.date) selectDate(state.date); throw e; } },
      onApprove: async (data) => {
        msg("Zahlung wird bestätigt …", "ok");
        try { const r = await api("capture", { body: { orderID: data.orderID } }); location.href = `buchung/?t=${r.token}&neu=1`; }
        catch (e) { msg(e.message); }
      },
      onCancel: () => msg("Zahlung abgebrochen. Dein Slot wird noch 15 Minuten für dich reserviert."),
      onError: () => msg("Bei der Zahlung ist ein Fehler aufgetreten. Bitte versuche es erneut."),
    }).render("#paypal");
  }

  // Nächsten freien Termin (kürzestes Paket) für die Startseite suchen
  async function nextFree() {
    const el = $("#nextSlot"); if (!el) return;
    const pk = state.cfg.packages.filter((p) => !p.full_day).sort((a, b) => a.minutes - b.minutes)[0] || state.cfg.packages[0];
    const now = new Date();
    for (let i = 0; i < 21; i++) {
      const iso = new Intl.DateTimeFormat("en-CA", { timeZone: TZ }).format(new Date(now.getTime() + i * 86400e3));
      const a = await api("availability", { q: "date=" + iso });
      const openFrom = new Date(a.open_from).getTime(), earliest = new Date(a.earliest).getTime();
      const busy = a.busy.map((b) => [new Date(b.starts_at).getTime(), new Date(b.ends_at).getTime()]);
      for (let m = state.cfg.open_hour * 60; m + pk.minutes <= state.cfg.close_hour * 60; m += 30) {
        const s = openFrom + (m - state.cfg.open_hour * 60) * 60e3, e = s + pk.minutes * 60e3;
        if (s >= earliest && !busy.some(([bs, be]) => s < be && e > bs)) {
          const day = i === 0 ? "Heute" : i === 1 ? "Morgen" : fmt(new Date(iso + "T12:00:00Z"), { weekday: "long", day: "numeric", month: "long" });
          el.textContent = `${day}, ab ${hm(m)} Uhr`;
          el.style.cursor = "pointer"; el.onclick = () => { selectDate(iso); document.getElementById("buchen").scrollIntoView({ behavior: "smooth" }); };
          return;
        }
      }
    }
    el.textContent = "Siehe Kalender unten";
  }

  async function init() {
    try {
      state.cfg = await api("config");
    } catch {
      $("#times").innerHTML = '<p class="empty">Buchung gerade nicht erreichbar. Bitte später erneut versuchen.</p>';
      const ns = $("#nextSlot"); if (ns) ns.textContent = "Siehe Kalender unten";
      return;
    }
    document.querySelectorAll("[data-pkg-price]").forEach((el) => { const p = state.cfg.packages.find((x) => x.key === el.dataset.pkgPrice); if (p) el.textContent = eur(p.price_cents).replace(",00", ""); });
    document.querySelectorAll("[data-pkg]").forEach((a) => a.addEventListener("click", () => selectPkg(a.dataset.pkg)));
    renderDays(); renderDurs(); summary();
    setupPayPal().catch((e) => msg(e.message));
    nextFree().catch(() => { const el = $("#nextSlot"); if (el) el.textContent = "Siehe Kalender unten"; });
  }
  init();
})();
