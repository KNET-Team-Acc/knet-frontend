/**
 * Panel de creador de eventos (knet-frontend#21): «Mis eventos › Mis eventos creados», solo para cuentas con
 * accountRole admin (knet-frontend#65; antes también organizer). Asistente por pasos contra /api/admin/* (api.admin en src/services/api.js):
 *   1 Detalles · 2 Días y agenda · 3 Charlas · 4 Speakers · 5 Misiones · 6 Recinto 3D · 7 Vista previa y publicar.
 * Un admin elige entre «Mis eventos» y «Todos los eventos» (st.scope): ve y edita los de cualquier organizador; los del
 * catálogo sembrado (catalog: true) salen en solo lectura porque db:seed los reescribe en cada despliegue.
 * Cada paso guarda en el servidor (borrador). Publicar lo hace visible en GET /api/events: el motor lo integra
 * como evento hosted (mergeEvents) con su agenda, misiones y recinto.
 * knet-frontend#36: aforo (detalles; barra inscritos/aforo en la lista), vistas «Inscritos» (st.view.k = "regs",
 * paginada y exportable a CSV) y «Calificaciones» ("rates") por evento, y varios temas por charla (st.topics, hasta 6,
 * del catálogo de GET /api/topics o escritos a mano) con un selector que se repinta solo (paintTopics).
 * knet-frontend#107: vista «QR de check-in» ("qr") con el QR firmado y estático de cada charla (knet-backend#44,
 * GET /api/admin/events/:id/checkin-codes): descargar en SVG e imprimir un cartel por página (también sirve para
 * «Guardar como PDF»). Los eventos del catálogo no tienen QR oficial: la vista lo explica y no pide códigos.
 *
 * El motor (knetApp.js) crea el panel con createOrganizer(ctx) y le delega los clics, envíos y cambios de
 * #appPanel que tengan data-org. Todos los textos van por ctx.t / ctx.tf (claves org.* de I18N en navigation.js).
 */

import { byDay, qrFileName, qrSvg } from "./checkin-qr.js";

export const ORG_STEPS = ["details", "days", "sessions", "speakers", "missions", "venue", "preview"];
const KINDS = ["Keynote", "Panel", "Taller", "Charla", "Networking"];
const MISSION_TYPES = ["presencial", "networking", "contenido", "quiz"];
const FORMATS = ["Presencial", "Híbrido", "Virtual"];
const DEFAULT_INFO = { tone: ["#1E1452", "#0E3A4A"], accent: "#BE82FF", lema: "", para: "", formato: ["Presencial"], agenda: [], llevas: [] };
const URL_RE = /^https?:\/\/[^\s"'<>`]+$/i;
const HEX_RE = /^#[0-9a-f]{6}$/i;
const TOPIC_MAX = 6;
const REG_PAGE = 50;
// Temas de respaldo si la API no responde GET /api/topics (los del evento se suman siempre)
const LOCAL_TOPICS = ["Agentes de IA", "IA generativa", "MCP", "RAG", "Datos", "Analítica", "Ciberseguridad", "Nube", "Gemelos digitales",
  "IoT", "Transición energética", "Smart cities", "Open Finance", "Fintech", "Educación", "Talento", "Liderazgo", "Producto", "Innovación", "Startups", "Sostenibilidad"];
// Comparar temas sin mayúsculas ni tildes
const fold = (s) => String(s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().trim();
const cleanTopic = (s) => String(s || "").replace(/[<>"]/g, "").replace(/\s+/g, " ").trim().slice(0, 60);

const clone = (o) => JSON.parse(JSON.stringify(o));
// JSON con las claves ordenadas: PostgreSQL (jsonb) no conserva el orden de las claves del recinto
const canon = (v) => (Array.isArray(v) ? `[${v.map(canon).join(",")}]` : v && typeof v === "object" ? `{${Object.keys(v).sort().map((k) => `${JSON.stringify(k)}:${canon(v[k])}`).join(",")}}` : JSON.stringify(v));
const lines = (v, max, len) => String(v || "").split(/\r?\n/).map((x) => x.trim()).filter(Boolean).slice(0, max).map((x) => x.slice(0, len));
const list = (v, max, len) => String(v || "").split(",").map((x) => x.trim()).filter(Boolean).slice(0, max).map((x) => x.slice(0, len));
// Lo que se guarda en la ficha va en español (la fuente): el inglés lo aplica el diccionario al mostrarlo
const daysTxt = (n) => (n === 1 ? "1 día" : `${n} días`);
const hashStr = (s) => { let h = 0; for (const c of String(s)) h = (h * 31 + c.charCodeAt(0)) | 0; return Math.abs(h); };

/** «10–11 may 2027», «30 may – 2 jun 2027» o «10 may 2027» a partir de los días AAAA-MM-DD */
export function dateLabelOf(days, locale = "es-CO") {
  if (!days.length) return "";
  const d = (iso) => new Date(`${iso}T12:00:00`);
  const a = d(days[0]), b = d(days[days.length - 1]);
  const day = (x) => x.getDate(), mon = (x) => x.toLocaleDateString(locale, { month: "short" }).replace(".", ""), yr = (x) => x.getFullYear();
  if (days.length === 1) return `${day(a)} ${mon(a)} ${yr(a)}`;
  if (a.getMonth() === b.getMonth() && yr(a) === yr(b)) return `${day(a)}–${day(b)} ${mon(a)} ${yr(a)}`;
  return `${day(a)} ${mon(a)}${yr(a) === yr(b) ? "" : " " + yr(a)} – ${day(b)} ${mon(b)} ${yr(b)}`;
}

export function createOrganizer(ctx) {
  const { api, ApiError, isOffline, t, tf, esc, svg, toast } = ctx;
  // Plural: «org.x.one» para 1 (p. ej. «1 charla»), «org.x» para el resto
  const tn = (k, n) => tf(n === 1 ? `${k}.one` : k, n);
  const st = { list: null, loading: false, cur: null, step: 0, busy: false, msg: null, ask: null, days: null, agenda: null, sDay: 0, dirty: false, scope: "mine",
    view: null, topics: [], topicCat: null };
  const allScope = () => st.scope === "all" && ctx.isAdmin();
  const notMine = (e) => !!(e && e.owner && e.owner.id && e.owner.id !== ctx.myId());
  // Repinta el panel (lo escrito y no guardado se descarta: dirty evita que un refresh() del motor lo borre antes)
  const rr = () => { st.dirty = false; ctx.rerender(); };

  /* ---------- Errores de la API en mensajes claros ---------- */
  function errText(e) {
    if (isOffline(e)) return t("org.err.offline");
    if (e instanceof ApiError) {
      const b = e.body || {};
      if (e.status === 403 && b.error === "forbidden_role") return t("org.err.role");
      if (e.status === 403) return t("org.err.owner");
      if (e.status === 401) return t("org.err.session");
      if (e.status === 404) return t("org.err.gone");
      if (b.error === "capacity_below_registrations") return tf("org.err.capBelow", b.registrations ?? "?");
      if (b.error === "validation_error" && Array.isArray(b.issues) && b.issues.length) return b.issues.map((i) => i.message).slice(0, 3).join(" · ");
      if (b.message) return b.message;
    }
    return t("org.err.generic");
  }
  const setMsg = (type, text) => { st.msg = text ? { type, text } : null; };
  /* El aviso se pinta en su sitio, sin repintar el panel: así no se pierde lo escrito en el formulario */
  function paintMsg() {
    const card = document.getElementById("orgCard"); if (!card) return;
    card.querySelectorAll(".org-msg[data-live]").forEach((x) => x.remove());
    const at = card.querySelector(".org-step-t") || card.querySelector(".pcard-h");
    if (at && st.msg) at.insertAdjacentHTML("afterend", msgHTML());
  }
  /* Error de validación del formulario: se avisa y se queda lo escrito */
  const fail = (text) => { setMsg("err", text); paintMsg(); };
  function lock(on) {
    const card = document.getElementById("orgCard"); if (!card) return;
    card.querySelectorAll("button, input, select, textarea").forEach((x) => { if (on) { if (!x.disabled) { x.disabled = true; x.dataset.orgLock = "1"; } } else if (x.dataset.orgLock) { x.disabled = false; delete x.dataset.orgLock; } });
    card.setAttribute("aria-busy", String(on));
  }
  /* Llama a la API con el panel bloqueado. Bien → repinta con lo que devolvió el servidor; mal → avisa sin repintar */
  async function run(fn, okText) {
    if (st.busy) return false;
    st.busy = true; setMsg(null); lock(true);
    try { await fn(); setMsg(okText ? "ok" : null, okText); st.busy = false; rr(); return true; }
    catch (e) {
      st.busy = false; lock(false); setMsg("err", errText(e)); paintMsg();
      if (e instanceof ApiError && e.status === 403 && (e.body || {}).error === "forbidden_role") ctx.onRoleLost();
      return false;
    }
  }
  const adopt = (r) => { st.cur = r.event; st.days = null; st.agenda = null; };

  /* ---------- Carga ---------- */
  async function loadList() {
    if (st.loading) return; st.loading = true;
    try { st.list = (await api.admin.listEvents({ all: allScope() })).events || []; setMsg(null); }
    catch (e) { st.list = st.list || []; setMsg("err", errText(e)); if (e instanceof ApiError && e.status === 403) ctx.onRoleLost(); }
    finally { st.loading = false; rr(); }
  }
  function open() { if (st.list === null && !st.cur) loadList(); }
  function startNew() { st.cur = { id: null, name: "", city: "", tags: [], industries: [], description: "", info: null, days: [], sessions: [], speakers: [], missions: [] }; st.step = 0; setMsg(null); }
  async function edit(id) {
    await run(async () => { adopt(await api.admin.getEvent(id)); st.step = 0; });
  }
  function backToList() { st.cur = null; st.step = 0; setMsg(null); st.ask = null; st.topics = []; loadList(); }

  /* ---------- Vistas ---------- */
  const info = () => ({ ...DEFAULT_INFO, ...clone(st.cur.info || {}) });
  const field = (label, html, wide) => `<label class="gf-f ${wide ? "gf-wide" : ""}"><span>${label}</span>${html}</label>`;
  const statusChip = (s) => s === "published" ? `<span class="chip chip-emerald">${svg("check")}${t("org.published")}</span>` : `<span class="chip">${svg("pen")}${t("org.draft")}</span>`;
  const msgHTML = () => st.msg ? `<p data-live class="org-msg ${st.msg.type === "err" ? "is-err" : "is-ok"}" role="${st.msg.type === "err" ? "alert" : "status"}">${svg(st.msg.type === "err" ? "info" : "check")}<span>${esc(st.msg.text)}</span></p>` : "";
  const busyAttr = () => (st.busy ? "disabled aria-busy=\"true\"" : "");
  // Etiqueta de botón: el guion no separa líneas («check‑in» se queda junto en pantallas estrechas)
  const nb = (k) => t(k).replace(/-/g, "‑");

  function itemActions(e) {
    const views = `<button type="button" class="btn btn-ghost btn-sm" data-org="regs" data-v="${esc(e.id)}" ${busyAttr()}>${svg("users")}${t("org.regs")}</button>
              <button type="button" class="btn btn-ghost btn-sm" data-org="rates" data-v="${esc(e.id)}" ${busyAttr()}>${svg("star")}${t("org.rates")}</button>
              <button type="button" class="btn btn-ghost btn-sm" data-org="qr" data-v="${esc(e.id)}" ${busyAttr()}>${svg("qr")}${nb("org.qr")}</button>`;
    if (e.catalog) return `<span class="chip" title="${esc(t("org.catalogHint"))}">${svg("lock")}${t("org.catalog")}</span>${views}`;
    return `${statusChip(e.status)}<button type="button" class="btn btn-ghost btn-sm" data-org="edit" data-v="${esc(e.id)}" ${busyAttr()}>${svg("pen")}${t("org.edit")}</button>${views}
              <button type="button" class="pill-btn ${st.ask === "del:" + e.id ? "danger" : ""}" data-org="del" data-v="${esc(e.id)}" ${busyAttr()}>${st.ask === "del:" + e.id ? t("org.delSure") : t("org.del")}</button>`;
  }
  /* Inscritos frente al aforo: barra y «Completo» (sin aforo, solo el número de inscritos) */
  const regsOf = (e) => (Number.isInteger(e.registrations) ? e.registrations : e.counts ? e.counts.registrations : 0) || 0;
  function capHTML(e) {
    const n = regsOf(e), cap = Number.isInteger(e.capacity) ? e.capacity : null;
    if (!cap) return `<span>${svg("users")}${tn("org.countRegs", n)}</span>`;
    const pct = Math.min(100, Math.round((n / cap) * 100)), full = n >= cap;
    return `<span class="org-cap ${full ? "is-full" : ""}"><span class="org-cap-bar" role="meter" aria-valuemin="0" aria-valuemax="${cap}" aria-valuenow="${n}" aria-label="${esc(tf("org.cap.aria", n, cap))}"><i style="width:${pct}%"></i></span><span class="tabular">${esc(tf("org.cap.of", n, cap))}</span>${full ? `<span class="chip chip-danger">${t("org.cap.full")}</span>` : ""}</span>`;
  }
  function listHTML() {
    const evs = st.list || [], all = allScope();
    return `<article class="pcard" id="orgCard">
      <header class="pcard-h"><div><span class="pcard-k">${t(ctx.isAdmin() ? "org.kickerAdmin" : "org.kicker")}</span><h2 class="pcard-t">${t(all ? "org.titleAll" : "org.title")}</h2><p class="text-mute text-[14px]" style="margin-top:4px">${t(all ? "org.ledeAll" : "org.lede")}</p></div>
        <button type="button" class="btn btn-primary btn-sm" data-org="new" ${busyAttr()}>${svg("spark")}${t("org.create")}</button></header>
      ${ctx.isAdmin() ? `<div class="me-seg org-scope" role="tablist" aria-label="${t("org.scopeLbl")}">${["mine", "all"].map((k) => `<button type="button" role="tab" class="me-seg-b" data-org="scope" data-v="${k}" aria-selected="${st.scope === k}" ${busyAttr()}>${svg(k === "mine" ? "pen" : "globe")}${t("org.scope." + k)}</button>`).join("")}</div>` : ""}
      ${msgHTML()}
      ${st.list === null || st.loading && !evs.length ? `<div class="dempty">${svg("clock")} ${t("org.loading")}</div>`
        : evs.length ? `<ul class="org-list">${evs.map((e) => `<li class="org-item" data-org-ev="${esc(e.id)}">
            <span class="org-cover" style="--a:${esc((e.info && e.info.tone && e.info.tone[0]) || "#1E1452")};--b:${esc((e.info && e.info.tone && e.info.tone[1]) || "#0E3A4A")}" aria-hidden="true">${esc((e.name || "?").slice(0, 1).toUpperCase())}</span>
            <div class="min-w-0"><div class="org-item-t">${esc(e.name)}</div>
              <div class="me-meta">${all && notMine(e) ? `<span class="org-owner">${svg("users")}${esc(tf("org.by", e.owner.name || e.owner.email || "?"))}</span>` : ""}<span>${svg("pin")}${esc(e.city)}</span><span>${svg("calendar")}${esc(e.dateLabel || t("org.noDates"))}</span><span>${svg("mic")}${tn("org.countTalks", e.counts ? e.counts.sessions : 0)}</span>${capHTML(e)}</div></div>
            <div class="org-item-a">${itemActions(e)}</div>
          </li>`).join("")}</ul>`
        : `<div class="me-empty">${svg("calendar")}<span>${t(all ? "org.emptyAll" : "org.empty")}</span><button type="button" class="pill-btn" data-org="new">${t("org.create")} ${svg("arrow")}</button></div>`}
    </article>`;
  }

  function stepperHTML() {
    const saved = !!st.cur.id;
    return `<ol class="org-steps" aria-label="${t("org.stepsLbl")}">${ORG_STEPS.map((k, i) => `<li><button type="button" class="org-step ${i === st.step ? "is-cur" : ""} ${done(k) ? "is-done" : ""}" data-org="step" data-v="${i}" ${saved || i === 0 ? "" : "disabled"} ${i === st.step ? 'aria-current="step"' : ""}><span class="org-step-n tabular">${i + 1}</span><span class="org-step-l">${t("org.step." + k)}</span></button></li>`).join("")}</ol>`;
  }
  function done(k) {
    const c = st.cur; if (!c || !c.id) return false;
    return { details: !!c.description, days: c.days.length > 0, sessions: c.sessions.length > 0, speakers: c.speakers.length > 0, missions: c.missions.length > 0, venue: !!c.venue, preview: c.status === "published" }[k];
  }

  function detailsHTML() {
    const c = st.cur, i = info(), cities = ctx.cities();
    const inds = Object.entries(ctx.industries());
    return `<form class="ne-form org-form" data-org-form="details" novalidate>
      ${field(t("org.f.name"), `<input class="input" name="name" maxlength="120" required value="${esc(c.name || "")}" placeholder="${t("org.f.namePh")}">`, true)}
      ${field(t("org.f.city"), `<select class="input" name="city">${cities.map((n) => `<option ${n === c.city ? "selected" : ""}>${esc(n)}</option>`).join("")}${c.city && !cities.includes(c.city) ? `<option selected>${esc(c.city)}</option>` : ""}</select>`)}
      ${field(t("org.f.venue"), `<input class="input" name="venueName" maxlength="160" value="${esc(c.venueName || "")}" placeholder="${t("org.f.venuePh")}">`)}
      ${field(t("org.f.format"), `<select class="input" name="format">${FORMATS.map((f) => `<option value="${f}" ${i.formato[0] === f ? "selected" : ""}>${t("org.fmt." + f)}</option>`).join("")}</select>`)}
      ${field(`${t("org.f.url")} <span class="text-mute">(${t("org.optional")})</span>`, `<input class="input" name="sourceUrl" type="url" maxlength="500" value="${esc(c.sourceUrl || "")}" placeholder="https://">`)}
      ${field(`${t("org.f.capacity")} <span class="text-mute">(${t("org.optional")})</span>`, `<input class="input" name="capacity" type="number" inputmode="numeric" min="1" max="100000" step="1" value="${Number.isInteger(c.capacity) ? c.capacity : ""}" placeholder="${t("org.f.capacityPh")}" aria-describedby="orgCapHint"><small class="text-mute text-[12px]" id="orgCapHint">${c.id ? esc(tf("org.f.capacityNow", regsOf(c))) : t("org.f.capacityHint")}</small>`)}
      ${field(t("org.f.desc"), `<textarea class="input" name="description" rows="3" maxlength="600" placeholder="${t("org.f.descPh")}">${esc(c.description || "")}</textarea>`, true)}
      ${field(t("org.f.para"), `<input class="input" name="para" maxlength="300" value="${esc(i.para)}" placeholder="${t("org.f.paraPh")}">`, true)}
      ${field(`${t("org.f.tags")} <span class="text-mute">(${t("org.f.tagsHint")})</span>`, `<input class="input" name="tags" maxlength="400" value="${esc((c.tags || []).join(", "))}" placeholder="Datos, IA, Cloud">`, true)}
      <fieldset class="gf-f gf-wide org-inds"><legend>${t("org.f.inds")}</legend><div class="org-chips">${inds.map(([k, d]) => `<label class="org-chk"><input type="checkbox" name="ind" value="${esc(k)}" ${(c.industries || []).includes(k) ? "checked" : ""}><span>${esc(d.label)}</span></label>`).join("")}</div></fieldset>
      ${field(`${t("org.f.llevas")} <span class="text-mute">(${t("org.f.oneLine")})</span>`, `<textarea class="input" name="llevas" rows="3" maxlength="1200">${esc(i.llevas.join("\n"))}</textarea>`, true)}
      <fieldset class="gf-f gf-wide"><legend>${t("org.f.cover")}</legend>
        <div class="org-cover-row"><span class="org-cover org-cover-lg" id="orgCoverPrev" style="--a:${esc(i.tone[0])};--b:${esc(i.tone[1])};--c:${esc(i.accent)}" aria-hidden="true">${esc((c.name || "K").slice(0, 1).toUpperCase())}</span>
          <label class="org-color"><span>${t("org.f.tone1")}</span><input type="color" name="tone0" value="${esc(i.tone[0])}"></label>
          <label class="org-color"><span>${t("org.f.tone2")}</span><input type="color" name="tone1" value="${esc(i.tone[1])}"></label>
          <label class="org-color"><span>${t("org.f.accent")}</span><input type="color" name="accent" value="${esc(i.accent)}"></label></div></fieldset>
      <div class="gf-wide gf-form-foot"><button type="submit" class="btn btn-primary" ${busyAttr()}>${svg("arrow")}${c.id ? t("org.saveNext") : t("org.createDraft")}</button></div>
    </form>`;
  }

  function daysHTML() {
    const c = st.cur, days = st.days || c.days.slice(), agenda = st.agenda || info().agenda.map((r) => r.slice());
    if (!st.days) st.days = days; if (!st.agenda) st.agenda = agenda;
    return `<form class="org-form" data-org-form="days" novalidate>
      <div class="av-lbl">${t("org.days.title")}</div>
      <p class="text-mute text-[13px]">${t("org.days.hint")}</p>
      <div class="org-rows">${days.map((d, i) => `<div class="org-row"><span class="org-row-n tabular">${tf("org.dayN", i + 1)}</span><input class="input" type="date" name="day" value="${esc(d)}" aria-label="${tf("org.dayN", i + 1)}" required><button type="button" class="btn btn-ghost btn-sm" data-org="dayDel" data-v="${i}" aria-label="${tf("org.days.del", i + 1)}">${svg("x")}</button></div>`).join("") || `<div class="dempty">${svg("calendar")} ${t("org.days.none")}</div>`}</div>
      <button type="button" class="pill-btn" data-org="dayAdd" ${days.length >= 14 ? "disabled" : ""}>${svg("calendar")}${t("org.days.add")}</button>
      <div class="av-lbl" style="margin-top:18px">${t("org.agenda.title")}</div>
      <p class="text-mute text-[13px]">${t("org.agenda.hint")}</p>
      <div class="org-rows">${agenda.map((r, i) => `<div class="org-row org-row-3"><input class="input" name="ag0" maxlength="40" value="${esc(r[0])}" placeholder="${t("org.agenda.when")}" aria-label="${t("org.agenda.when")}"><input class="input" name="ag1" maxlength="80" value="${esc(r[1])}" placeholder="${t("org.agenda.what")}" aria-label="${t("org.agenda.what")}"><input class="input" name="ag2" maxlength="200" value="${esc(r[2])}" placeholder="${t("org.agenda.detail")}" aria-label="${t("org.agenda.detail")}"><button type="button" class="btn btn-ghost btn-sm" data-org="agDel" data-v="${i}" aria-label="${t("org.agenda.del")}">${svg("x")}</button></div>`).join("")}</div>
      <button type="button" class="pill-btn" data-org="agAdd" ${agenda.length >= 12 ? "disabled" : ""}>${svg("clock")}${t("org.agenda.add")}</button>
      <div class="gf-form-foot"><button type="submit" class="btn btn-primary" ${busyAttr()}>${svg("arrow")}${t("org.saveNext")}</button></div>
    </form>`;
  }
  /* Lo escrito en el paso 2 antes de agregar o quitar filas (si no, se perdería al repintar) */
  function readDaysForm(f) {
    if (!f) return;
    st.days = [...f.querySelectorAll("[name=day]")].map((x) => x.value);
    const a = [...f.querySelectorAll("[name=ag0]")], b = [...f.querySelectorAll("[name=ag1]")], c = [...f.querySelectorAll("[name=ag2]")];
    st.agenda = a.map((x, i) => [x.value, b[i].value, c[i].value]);
  }

  function sessionsHTML() {
    const c = st.cur;
    if (!c.days.length) return `<div class="me-empty">${svg("calendar")}<span>${t("org.ses.noDays")}</span><button type="button" class="pill-btn" data-org="step" data-v="1">${t("org.step.days")} ${svg("arrow")}</button></div>`;
    const day = Math.min(st.sDay, c.days.length - 1), mine = c.sessions.filter((s) => s.day === day).sort((a, b) => a.time.localeCompare(b.time));
    return `<div class="me-seg org-dayseg" role="tablist" aria-label="${t("org.ses.days")}">${c.days.map((d, i) => `<button type="button" role="tab" class="me-seg-b" data-org="sday" data-v="${i}" aria-selected="${i === day}">${tf("org.dayN", i + 1)} · ${esc(ctx.dayTxt(d))}</button>`).join("")}</div>
      <ul class="org-list">${mine.map((s) => `<li class="org-item org-item-s"><span class="time tabular">${esc(s.time)}</span><div class="min-w-0"><div class="org-item-t">${esc(s.title)}</div><div class="me-meta"><span class="chip">${esc(t("org.kind." + s.kind))}</span>${s.room ? `<span>${svg("pin")}${esc(s.room)}</span>` : ""}${s.speaker ? `<span>${svg("mic")}${esc(s.speaker)}</span>` : ""}</div>${topicsOf(s).length ? `<div class="org-ttags">${topicsOf(s).map((x) => `<span class="chip">${esc(x)}</span>`).join("")}</div>` : ""}</div>
        <button type="button" class="btn btn-ghost btn-sm" data-org="sesDel" data-v="${s.id}" aria-label="${tf("org.ses.del", s.title)}" ${busyAttr()}>${svg("x")}</button></li>`).join("") || `<li class="dempty">${svg("mic")} ${t("org.ses.none")}</li>`}</ul>
      <form class="ne-form org-form" data-org-form="session" novalidate>
        <div class="av-lbl gf-wide">${t("org.ses.add")}</div>
        <input type="hidden" name="day" value="${day}">
        ${field(t("org.f.time"), `<input class="input" type="time" name="time" value="09:00" required>`)}
        ${field(t("org.f.kind"), `<select class="input" name="kind">${KINDS.map((k) => `<option value="${k}">${t("org.kind." + k)}</option>`).join("")}</select>`)}
        ${field(t("org.f.title"), `<input class="input" name="title" maxlength="160" required placeholder="${t("org.f.titlePh")}">`, true)}
        ${field(t("org.f.room"), `<input class="input" name="room" maxlength="80" placeholder="${t("org.f.roomPh")}">`)}
        ${field(t("org.f.speaker"), `<input class="input" name="speaker" maxlength="120" list="orgSpk"><datalist id="orgSpk">${c.speakers.map((p) => `<option value="${esc(p.name)}">`).join("")}</datalist>`)}
        <fieldset class="gf-f gf-wide org-topics"><legend>${t("org.f.topics")} <span class="text-mute">(${tf("org.f.topicsHint", TOPIC_MAX)})</span></legend><div id="orgTopics">${topicsHTML()}</div></fieldset>
        <div class="gf-wide gf-form-foot"><button type="submit" class="btn btn-primary" ${busyAttr()}>${svg("spark")}${t("org.ses.addBtn")}</button></div>
      </form>`;
  }

  /* ---------- Temas de las charlas (hasta 6, del catálogo o propios) ---------- */
  const topicsOf = (s) => (Array.isArray(s.tags) && s.tags.length ? s.tags : s.tag ? [s.tag] : []);
  function topicCatalog() {
    const out = new Map();
    [...(st.cur.tags || []), ...(st.topicCat || LOCAL_TOPICS)].forEach((x) => { const c = cleanTopic(x); if (c && !out.has(fold(c))) out.set(fold(c), c); });
    return [...out.values()];
  }
  async function loadTopics() {
    if (st.topicCat) return;
    st.topicCat = LOCAL_TOPICS;
    try { const r = await api.topics(); if (Array.isArray(r.topics) && r.topics.length) { st.topicCat = r.topics.map(cleanTopic).filter(Boolean).slice(0, 200); paintTopics(); } } catch { /* sin API: catálogo local */ }
  }
  function topicsHTML(q = "") {
    const sel = st.topics, full = sel.length >= TOPIC_MAX, nq = fold(q), have = new Set(sel.map(fold));
    const sug = full ? [] : topicCatalog().filter((x) => !have.has(fold(x)) && (!nq || fold(x).includes(nq))).slice(0, 10);
    const custom = cleanTopic(q), canAdd = !full && custom && !have.has(fold(custom)) && !topicCatalog().some((x) => fold(x) === fold(custom));
    return `<div class="org-tsel" aria-live="polite">${sel.map((x, i) => `<span class="org-tchip">${esc(x)}<button type="button" data-org="topicDel" data-v="${i}" aria-label="${esc(tf("org.topic.del", x))}">${svg("x")}</button></span>`).join("") || `<span class="text-mute text-[13px]">${t("org.topic.none")}</span>`}</div>
      ${full ? `<p class="text-mute text-[12.5px]">${tf("org.topic.max", TOPIC_MAX)}</p>` : `<input class="input" id="orgTopicQ" type="search" maxlength="60" autocomplete="off" value="${esc(q)}" placeholder="${t("org.topic.ph")}" aria-label="${t("org.topic.ph")}">
      <div class="org-tsug">${sug.map((x) => `<button type="button" class="org-chk" data-org="topicAdd" data-v="${esc(x)}"><span aria-hidden="true">+</span>${esc(x)}</button>`).join("")}${canAdd ? `<button type="button" class="org-chk is-new" data-org="topicAdd" data-v="${esc(custom)}">${esc(tf("org.topic.add", custom))}</button>` : ""}${!sug.length && !canAdd && nq ? `<span class="text-mute text-[13px]">${esc(tf("org.topic.noMatch", q))}</span>` : ""}</div>`}`;
  }
  /* Repinta solo el selector (sin tocar el resto del formulario de la charla) */
  function paintTopics(focusQ) {
    const box = document.getElementById("orgTopics"); if (!box) return;
    const q = document.getElementById("orgTopicQ"), val = q ? q.value : "";
    box.innerHTML = topicsHTML(focusQ === "clear" ? "" : val);
    const nq = document.getElementById("orgTopicQ");
    if (focusQ && nq) { nq.focus(); nq.setSelectionRange(nq.value.length, nq.value.length); }
  }
  function addTopic(x) {
    const c = cleanTopic(x); if (!c || st.topics.length >= TOPIC_MAX || st.topics.some((y) => fold(y) === fold(c))) return;
    st.topics.push(c); st.dirty = true; paintTopics("clear");
  }

  /* ---------- Inscritos y calificaciones de un evento ---------- */
  async function openView(k, id) {
    const e = (st.list || []).find((x) => x.id === id) || (st.cur && st.cur.id === id ? st.cur : { id, name: id });
    st.view = { k, ev: e, data: null, offset: 0, err: null }; setMsg(null); rr();
    await loadView();
  }
  async function loadView() {
    const v = st.view; if (!v) return;
    // Catálogo: su agenda la recomienda la IA y no tiene QR oficial (el servidor respondería 409 catalog_event)
    if (v.k === "qr" && v.ev.catalog) { v.data = { catalog: true }; v.err = null; rr(); return; }
    v.loading = true;
    try {
      v.data = v.k === "regs" ? await api.admin.listRegistrations(v.ev.id, { limit: REG_PAGE, offset: v.offset })
        : v.k === "qr" ? await api.admin.checkinCodes(v.ev.id) : await api.admin.surveys(v.ev.id);
      v.err = null;
    }
    catch (e) {
      if (v.k === "qr" && e instanceof ApiError && (e.body || {}).error === "catalog_event") { v.data = { catalog: true }; v.err = null; return; }
      v.err = errText(e); if (e instanceof ApiError && e.status === 403 && (e.body || {}).error === "forbidden_role") ctx.onRoleLost(); }
    finally { v.loading = false; if (st.view === v) rr(); }
  }
  const fmtDate = (iso) => { const d = new Date(iso); return Number.isNaN(d.getTime()) ? "" : d.toLocaleDateString(ctx.locale(), { day: "numeric", month: "short", year: "numeric" }); };
  function regsHTML(v) {
    const d = v.data, e = v.ev;
    if (!d) return `<div class="dempty">${svg("clock")} ${t("org.loading")}</div>`;
    const rows = d.registrations || [], from = d.total ? v.offset + 1 : 0, to = v.offset + rows.length;
    // El correo solo llega para el admin (responsable del tratamiento de los datos); el organizador no lo ve
    const mail = rows.some((r) => r.email);
    return `<div class="org-vsum">${capHTML({ ...e, capacity: d.capacity, registrations: d.total })}
        <button type="button" class="btn btn-ghost btn-sm" data-org="csv" ${d.total ? "" : "disabled"} ${busyAttr()}>${svg("file")}${t("org.regs.csv")}</button></div>
      ${rows.length ? `<div class="org-table ${mail ? "" : "no-mail"}" role="table" aria-label="${esc(tf("org.regs.title", e.name))}">
        <div class="org-tr org-th" role="row"><span role="columnheader">${t("org.regs.name")}</span><span role="columnheader">${t("org.regs.role")}</span>${mail ? `<span role="columnheader">${t("org.regs.email")}</span>` : ""}<span role="columnheader">${t("org.regs.date")}</span></div>
        ${rows.map((r) => `<div class="org-tr" role="row"><span role="cell" class="org-td-n" data-l="${t("org.regs.name")}"><b>${esc(r.name || "—")}</b></span><span role="cell" data-l="${t("org.regs.role")}">${esc([r.role, r.company].filter(Boolean).join(" · ") || "—")}</span>${mail ? `<span role="cell" data-l="${t("org.regs.email")}" class="org-td-e">${esc(r.email || "—")}</span>` : ""}<span role="cell" data-l="${t("org.regs.date")}" class="tabular">${esc(fmtDate(r.createdAt))}</span></div>`).join("")}
      </div>
      <div class="org-pager"><span class="text-mute text-[13px] tabular">${esc(tf("org.regs.range", from, to, d.total))}</span>
        <span class="flex gap-2"><button type="button" class="btn btn-ghost btn-sm" data-org="page" data-v="-1" ${v.offset > 0 ? "" : "disabled"}>${svg("chevl")}${t("org.prev")}</button><button type="button" class="btn btn-ghost btn-sm" data-org="page" data-v="1" ${to < d.total ? "" : "disabled"}>${t("org.next")}${svg("chev")}</button></span></div>`
      : `<div class="me-empty">${svg("users")}<span>${t("org.regs.empty")}</span></div>`}`;
  }
  function ratesHTML(v) {
    const d = v.data;
    if (!d) return `<div class="dempty">${svg("clock")} ${t("org.loading")}</div>`;
    if (!d.count) return `<div class="me-empty">${svg("star")}<span>${t("org.rates.empty")}</span></div>`;
    const dist = d.distribution || {}, max = Math.max(1, ...[1, 2, 3, 4, 5].map((n) => dist[n] || 0)), avg = Number(d.avgRating) || 0;
    const notes = (d.responses || []).filter((r) => r.comment || (r.answers && Array.isArray(r.answers.best) && r.answers.best.length));
    return `<div class="org-rate">
        <div class="org-rate-avg"><b class="tabular">${avg.toFixed(1)}</b><span class="org-stars" aria-label="${esc(tf("org.rates.avgAria", avg.toFixed(1)))}">${[1, 2, 3, 4, 5].map((n) => `<i class="${avg >= n - 0.25 ? "on" : avg >= n - 0.75 ? "half" : ""}">★</i>`).join("")}</span>
          <span class="text-mute text-[13px]">${tn("org.rates.count", d.count)}${d.avgNps != null ? ` · ${esc(tf("org.rates.nps", Number(d.avgNps).toFixed(1)))}` : ""}</span></div>
        <ul class="org-dist" aria-label="${t("org.rates.dist")}">${[5, 4, 3, 2, 1].map((n) => `<li><span class="tabular">${n}★</span><span class="org-dist-bar"><i style="width:${Math.round(((dist[n] || 0) / max) * 100)}%"></i></span><span class="tabular text-mute">${dist[n] || 0}</span></li>`).join("")}</ul>
      </div>
      <h4 class="av-lbl" style="margin-top:6px">${t("org.rates.comments")}</h4>
      ${notes.length ? `<ul class="org-notes">${notes.map((r) => `<li><div class="org-note-h"><span class="org-stars sm">${[1, 2, 3, 4, 5].map((n) => `<i class="${r.rating >= n ? "on" : ""}">★</i>`).join("")}</span><span class="text-mute text-[12.5px]">${esc(r.sessionTitle ? tf("org.rates.session", r.sessionTitle) : t("org.rates.event"))} · ${esc(fmtDate(r.createdAt))}</span></div>
          ${r.comment ? `<p>${esc(r.comment)}</p>` : ""}${r.answers && Array.isArray(r.answers.best) && r.answers.best.length ? `<div class="org-ttags">${r.answers.best.map((x) => `<span class="chip">${esc(x)}</span>`).join("")}</div>` : ""}</li>`).join("")}</ul>`
      : `<p class="text-mute text-[13.5px]">${t("org.rates.noComments")}</p>`}`;
  }
  const VIEWS = { regs: ["users", "org.regs"], rates: ["star", "org.rates"], qr: ["qr", "org.qr"] };
  function viewHTML() {
    const v = st.view, e = v.ev;
    return `<article class="pcard" id="orgCard">
      <header class="pcard-h org-vhead"><div class="min-w-0"><span class="pcard-k">${t(VIEWS[v.k][1])}</span><h2 class="pcard-t">${esc(e.name || e.id)}</h2></div>
        <button type="button" class="btn btn-ghost btn-sm" data-org="vback">${svg("chevl")}${t("org.back")}</button></header>
      <nav class="me-seg org-vtabs" aria-label="${esc(t("org.views"))}">${Object.entries(VIEWS).map(([k, [ic, lbl]]) => `<button type="button" class="me-seg-b" data-org="${k}" data-v="${esc(e.id)}" ${k === v.k ? 'aria-current="page"' : ""}>${svg(ic)}<span>${nb(lbl)}</span></button>`).join("")}</nav>
      ${msgHTML()}
      ${v.err ? `<p class="org-msg is-err" role="alert">${svg("info")}<span>${esc(v.err)}</span></p>` : v.k === "regs" ? regsHTML(v) : v.k === "qr" ? qrHTML(v) : ratesHTML(v)}
    </article>`;
  }

  /* ---------- QR de check-in de cada charla (knet-frontend#107) ---------- */
  const dayLine = (ev, day) => {
    const iso = ev && Array.isArray(ev.days) ? ev.days[day] : null, d = iso ? new Date(`${iso}T12:00:00`) : null;
    const date = d && !Number.isNaN(d.getTime()) ? d.toLocaleDateString(ctx.locale(), { weekday: "long", day: "numeric", month: "long" }) : "";
    return date ? tf("org.qr.dayDate", day + 1, date) : tf("org.qr.day", day + 1);
  };
  const talkMeta = (x) => [x.time, x.room || t("org.roomTbc"), x.speaker].filter(Boolean).join(" · ");
  function qrHTML(v) {
    const d = v.data;
    if (!d) return `<div class="dempty">${svg("clock")} ${t("org.loading")}</div>`;
    if (d.catalog) return `<p class="org-note org-qr-none" role="note">${svg("lock")}<span>${t("org.qr.catalog")}</span></p>`;
    const all = d.sessions || [];
    if (!all.length) return `<p class="org-note org-qr-none" role="note">${svg("mic")}<span>${t("org.qr.empty")}</span></p>`;
    return `<p class="text-mute text-[14px]" style="margin-top:-6px">${t("org.qr.lede")}</p>
      ${d.status !== "published" ? `<p class="org-msg is-warn" role="status">${svg("info")}<span>${t("org.qr.draft")}</span></p>` : ""}
      <div class="org-vsum"><span class="org-qr-count">${svg("mic")}${tn("org.countTalks", all.length)}</span>
        <button type="button" class="btn btn-primary btn-sm" data-org="qrprint" data-v="">${svg("file")}${t("org.qr.printAll")}</button></div>
      <p class="text-mute text-[13px]">${t("org.qr.pdfHint")}</p>
      ${byDay(all).map((g) => `<section class="org-qr-day"><h3 class="av-lbl">${esc(dayLine(v.ev, g.day))}</h3>
        <ul class="org-qr-grid">${g.sessions.map((x) => `<li class="org-qr-item" data-qr-code="${esc(x.sessionCode)}">
          <div class="org-qr-img">${qrSvg(x.token, { label: tf("org.qr.aria", x.title) })}</div>
          <div class="org-qr-info"><b class="org-qr-t">${esc(x.title)}</b><span class="text-mute text-[13px]">${esc(talkMeta(x))}</span><code class="org-qr-code">${esc(x.sessionCode)}</code>
            <span class="org-qr-acts"><button type="button" class="btn btn-ghost btn-sm" data-org="qrsvg" data-v="${esc(x.sessionCode)}" aria-label="${esc(tf("org.qr.svgAria", x.title))}">${svg("file")}${t("org.qr.svg")}</button><button type="button" class="btn btn-ghost btn-sm" data-org="qrprint" data-v="${esc(x.sessionCode)}" aria-label="${esc(tf("org.qr.printAria", x.title))}">${svg("file")}${t("org.qr.print")}</button></span></div>
        </li>`).join("")}</ul></section>`).join("")}`;
  }
  const qrSessions = (code) => { const d = st.view && st.view.data, all = (d && d.sessions) || []; return code ? all.filter((x) => x.sessionCode === code) : byDay(all).flatMap((g) => g.sessions); };
  function downloadQr(code) {
    const x = qrSessions(code)[0]; if (!x) return;
    const url = URL.createObjectURL(new Blob([qrSvg(x.token, { label: tf("org.qr.aria", x.title), cls: "" })], { type: "image/svg+xml" }));
    const a = document.createElement("a"); a.href = url; a.download = qrFileName(x.sessionCode); document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
  }
  /* Un cartel por página (@media print de 06-organizer.css): al imprimir solo sale #orgPrint */
  function clearPrint() { const n = document.getElementById("orgPrint"); if (n) n.remove(); document.body.classList.remove("org-printing"); }
  function printQr(code) {
    const v = st.view, list = qrSessions(code); if (!v || !list.length) return;
    clearPrint();
    const box = document.createElement("div"); box.id = "orgPrint";
    box.innerHTML = list.map((x) => `<section class="org-poster" data-qr-code="${esc(x.sessionCode)}">
        <p class="org-poster-k">${t("org.qr.poster.k")} · ${esc(v.ev.name || "")}</p>
        <h1 class="org-poster-t">${esc(x.title)}</h1>
        <p class="org-poster-m">${esc(dayLine(v.ev, x.day))} · ${esc(talkMeta(x))}</p>
        <div class="org-poster-qr">${qrSvg(x.token, { label: tf("org.qr.aria", x.title), cls: "" })}</div>
        <p class="org-poster-how">${t("org.qr.poster.how")}</p>
        <p class="org-poster-c">${esc(x.sessionCode)}</p>
      </section>`).join("");
    document.body.appendChild(box); document.body.classList.add("org-printing");
    window.addEventListener("afterprint", clearPrint, { once: true });
    window.print();
  }
  /* CSV con todos los inscritos (se piden de 200 en 200). BOM para que Excel lea las tildes */
  async function exportCsv() {
    const v = st.view; if (!v || v.k !== "regs") return;
    await run(async () => {
      const all = [];
      for (let off = 0; off < 20000; off += 200) {
        const r = await api.admin.listRegistrations(v.ev.id, { limit: 200, offset: off });
        all.push(...(r.registrations || [])); if (all.length >= r.total || !(r.registrations || []).length) break;
      }
      const cell = (x) => { const s = String(x ?? ""); return /[",\n;]/.test(s) || /^[=+\-@]/.test(s) ? `"${(/^[=+\-@]/.test(s) ? "'" : "") + s.replace(/"/g, '""')}"` : s; };
      // Columna de correo solo si el servidor lo envió (admin)
      const mail = all.some((r) => r.email);
      const head = ["org.regs.name", ...(mail ? ["org.regs.email"] : []), "org.regs.roleOnly", "org.regs.company", "org.regs.industry", "org.regs.date"].map((k) => cell(t(k))).join(",");
      const body = all.map((r) => [r.name, ...(mail ? [r.email] : []), r.role, r.company, r.industry, r.createdAt].map(cell).join(",")).join("\r\n");
      const url = URL.createObjectURL(new Blob(["\ufeff" + head + "\r\n" + body], { type: "text/csv;charset=utf-8" }));
      const a = document.createElement("a"); a.href = url; a.download = `inscritos-${v.ev.id}.csv`; document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 2000);
    }, t("org.regs.csvOk"));
  }

  function speakersHTML() {
    const c = st.cur;
    return `<ul class="org-list">${c.speakers.map((p) => `<li class="org-item"><span class="org-spk">${p.avatar ? ctx.avatarSVG(p.avatar, 44) : `<span class="team-avatar" style="width:44px;height:44px;font-size:15px">${esc(ctx.initialsOf(p.name))}</span>`}</span>
        <div class="min-w-0"><div class="org-item-t">${esc(p.name)}</div><div class="text-[13px] text-mute">${esc([p.role, p.org].filter(Boolean).join(" · "))}</div>${p.talk ? `<div class="text-[13px]">${esc(p.talk)}</div>` : ""}</div>
        <button type="button" class="btn btn-ghost btn-sm" data-org="spkDel" data-v="${p.id}" aria-label="${tf("org.spk.del", p.name)}" ${busyAttr()}>${svg("x")}</button></li>`).join("") || `<li class="dempty">${svg("mic")} ${t("org.spk.none")}</li>`}</ul>
      <form class="ne-form org-form" data-org-form="speaker" novalidate>
        <div class="av-lbl gf-wide">${t("org.spk.add")}</div>
        ${field(t("org.f.spkName"), `<input class="input" name="name" maxlength="120" required>`)}
        ${field(t("org.f.spkRole"), `<input class="input" name="role" maxlength="120">`)}
        ${field(t("org.f.spkOrg"), `<input class="input" name="org" maxlength="120">`)}
        ${field(t("org.f.spkTalk"), `<input class="input" name="talk" maxlength="200">`)}
        ${field(t("org.f.spkBio"), `<textarea class="input" name="bio" rows="3" maxlength="800"></textarea>`, true)}
        ${field(t("org.f.avatar"), `<select class="input" name="avatar"><option value="">${t("org.av.initials")}</option>${ctx.avatarStyles().map(([k, l]) => `<option value="${esc(k)}">${esc(l)}</option>`).join("")}</select>`)}
        <div class="gf-wide gf-form-foot"><button type="submit" class="btn btn-primary" ${busyAttr()}>${svg("users")}${t("org.spk.addBtn")}</button></div>
      </form>`;
  }

  function missionsHTML() {
    const c = st.cur;
    return `<p class="text-mute text-[13px]">${t("org.mis.hint")}</p>
      <ul class="org-list">${c.missions.map((m) => `<li class="org-item"><span class="ico-tile" style="width:40px;height:40px;background:rgba(61,107,255,.1);color:var(--t-blue)">${svg(m.icon)}</span>
        <div class="min-w-0"><div class="org-item-t">${esc(m.title)}</div><div class="text-[13px] text-mute">${esc(t("org.mtype." + ((m.tags || [])[0] || "presencial")))}${m.subtitle ? " · " + esc(m.subtitle) : ""} · +${m.xp} XP</div></div>
        <button type="button" class="btn btn-ghost btn-sm" data-org="misDel" data-v="${esc(m.code)}" aria-label="${tf("org.mis.del", m.title)}" ${busyAttr()}>${svg("x")}</button></li>`).join("") || `<li class="dempty">${svg("trophy")} ${t("org.mis.none")}</li>`}</ul>
      <form class="ne-form org-form" data-org-form="mission" novalidate>
        <div class="av-lbl gf-wide">${t("org.mis.add")}</div>
        ${field(t("org.f.mtype"), `<select class="input" name="type">${MISSION_TYPES.map((k) => `<option value="${k}">${t("org.mtype." + k)}</option>`).join("")}</select>`)}
        ${field(t("org.f.xp"), `<input class="input" type="number" name="xp" min="10" max="500" step="10" value="100" required>`)}
        ${field(t("org.f.mtitle"), `<input class="input" name="title" maxlength="120" required placeholder="${t("org.f.mtitlePh")}">`, true)}
        ${field(t("org.f.cond"), `<input class="input" name="condition" maxlength="200" placeholder="${t("org.f.condPh")}">`, true)}
        <div class="gf-wide gf-form-foot"><button type="submit" class="btn btn-primary" ${busyAttr()}>${svg("trophy")}${t("org.mis.addBtn")}</button></div>
      </form>`;
  }

  function venueHTML() {
    const c = st.cur, tpls = ctx.venueTemplates(), curKey = c.venue ? tpls.find(([, , v]) => canon(v) === canon(c.venue)) : null;
    return `<p class="text-mute text-[13px]">${t("org.ven.hint")}</p>
      <div class="org-venues" role="radiogroup" aria-label="${t("org.step.venue")}">
        ${tpls.map(([k, label, v]) => `<button type="button" role="radio" class="org-venue ${curKey && curKey[0] === k ? "is-on" : ""}" aria-checked="${!!(curKey && curKey[0] === k)}" data-org="venue" data-v="${esc(k)}" ${busyAttr()}>
          <span class="org-venue-k">${svg("layers")}${esc(label)}</span><span class="text-[12.5px] text-mute">${tn("org.ven.zones", v.z.length)}</span>
          <span class="org-venue-z">${v.z.map((z) => `<span class="chip">${esc(z[0])}</span>`).join("")}</span></button>`).join("")}
        <button type="button" role="radio" class="org-venue ${!c.venue ? "is-on" : ""}" aria-checked="${!c.venue}" data-org="venue" data-v="" ${busyAttr()}><span class="org-venue-k">${svg("x")}${t("org.ven.none")}</span><span class="text-[12.5px] text-mute">${t("org.ven.noneHint")}</span></button>
      </div>
      ${c.venue && !curKey ? `<p class="text-[13px] text-mute">${t("org.ven.custom")}</p>` : ""}`;
  }

  function missing() {
    const c = st.cur, m = [];
    if (!c.description) m.push(t("org.miss.desc"));
    if (!c.info) m.push(t("org.miss.info"));
    if (!c.days.length) m.push(t("org.miss.days"));
    if (!c.sessions.length) m.push(t("org.miss.sessions"));
    return m;
  }
  function previewHTML() {
    const c = st.cur, i = info(), miss = missing(), pub = c.status === "published";
    const row = (ok, label, k) => `<li class="${ok ? "ok" : ""}">${svg(ok ? "check" : "info")}<span>${label}</span>${ok ? "" : `<button type="button" class="gf-link" data-org="step" data-v="${k}">${t("org.fix")}</button>`}</li>`;
    return `<div class="org-prev" style="--a:${esc(i.tone[0])};--b:${esc(i.tone[1])};--c:${esc(i.accent)}">
        ${statusChip(c.status)}<h3 class="font-display font-bold text-xl">${esc(c.name)}</h3>
        <div class="me-meta"><span>${svg("pin")}${esc(c.city)}${c.venueName ? " · " + esc(c.venueName) : ""}</span><span>${svg("calendar")}${esc(c.dateLabel || t("org.noDates"))}</span></div>
        <p>${esc(c.description || "")}</p>
        <div class="org-prev-tags">${(c.tags || []).map((x) => `<span class="chip">${esc(x)}</span>`).join("")}</div>
      </div>
      <ul class="org-check">
        ${row(!!c.description && !!c.info, t("org.chk.details"), 0)}${row(c.days.length > 0, tn("org.chk.days", c.days.length), 1)}${row(c.sessions.length > 0, tn("org.chk.sessions", c.sessions.length), 2)}
        ${row(c.speakers.length > 0, tn("org.chk.speakers", c.speakers.length), 3)}${row(c.missions.length > 0, tn("org.chk.missions", c.missions.length), 4)}${row(!!c.venue, c.venue ? t("org.chk.venue") : t("org.chk.noVenue"), 5)}
      </ul>
      ${miss.length && !pub ? `<p class="org-msg is-err" role="status">${svg("info")}<span>${tf("org.missing", miss.join(", "))}</span></p>` : ""}
      <div class="gf-form-foot">${pub ? `<button type="button" class="btn btn-ghost" data-org="unpublish" ${busyAttr()}>${t("org.unpublish")}</button><button type="button" class="btn btn-primary" data-org="explore">${svg("map")}${t("org.seeExplore")}</button>`
        : `<button type="button" class="btn btn-primary" data-org="publish" ${miss.length || st.busy ? "disabled" : ""}>${svg("check")}${t("org.publish")}</button>`}</div>`;
  }

  function wizardHTML() {
    const k = ORG_STEPS[st.step], body = { details: detailsHTML, days: daysHTML, sessions: sessionsHTML, speakers: speakersHTML, missions: missionsHTML, venue: venueHTML, preview: previewHTML }[k]();
    return `<article class="pcard" id="orgCard">
      <header class="pcard-h"><div><span class="pcard-k">${st.cur.id ? t("org.editing") : t("org.newEv")}</span><h2 class="pcard-t">${esc(st.cur.name || t("org.untitled"))}</h2></div>
        <div class="flex items-center gap-2">${st.cur.id ? statusChip(st.cur.status) : ""}<button type="button" class="btn btn-ghost btn-sm" data-org="back">${svg("chevl")}${t("org.back")}</button></div></header>
      ${notMine(st.cur) ? `<p class="org-msg is-admin" role="note">${svg("shield")}<span>${esc(tf("org.adminEditing", st.cur.owner.name || st.cur.owner.email || "?"))}</span></p>` : ""}
      ${stepperHTML()}
      <section class="org-body" aria-labelledby="orgStepT"><h3 class="org-step-t" id="orgStepT">${tf("org.stepOf", st.step + 1, ORG_STEPS.length)} · ${t("org.step." + k)}</h3>${msgHTML()}${body}</section>
      ${st.cur.id ? `<div class="org-nav">${st.step > 0 ? `<button type="button" class="btn btn-ghost btn-sm" data-org="step" data-v="${st.step - 1}">${svg("chevl")}${t("org.prev")}</button>` : "<span></span>"}${st.step < ORG_STEPS.length - 1 ? `<button type="button" class="btn btn-ghost btn-sm" data-org="step" data-v="${st.step + 1}">${t("org.next")}${svg("chev")}</button>` : ""}</div>` : ""}
    </article>`;
  }

  const html = () => (st.view ? viewHTML() : st.cur ? wizardHTML() : listHTML());

  /* ---------- Acciones ---------- */
  async function saveDetails(f) {
    const c = st.cur, d = {
      name: f.name.value.trim(), city: f.city.value, venueName: f.venueName.value.trim(), sourceUrl: f.sourceUrl.value.trim(), description: f.description.value.trim(),
      tags: list(f.tags.value, 12, 60), industries: [...f.querySelectorAll("[name=ind]:checked")].map((x) => x.value),
    };
    const capRaw = f.capacity.value.trim(), capacity = capRaw === "" ? null : Number(capRaw);
    const bad = d.name.length < 3 ? t("org.v.name") : !d.city ? t("org.v.city") : d.description.length < 20 ? t("org.v.desc")
      : d.sourceUrl && !URL_RE.test(d.sourceUrl) ? t("org.v.url") : !d.industries.length ? t("org.v.inds") : !d.tags.length ? t("org.v.tags")
      : capacity !== null && !(Number.isInteger(capacity) && capacity >= 1 && capacity <= 100000) ? t("org.v.capacity")
      : capacity !== null && c.id && capacity < regsOf(c) ? tf("org.err.capBelow", regsOf(c)) : "";
    if (bad) { fail(bad); return; }
    const pos = ctx.cityPos(d.city), body = { ...d, capacity, sourceUrl: d.sourceUrl || null, ...(pos ? { lat: pos[0], lon: pos[1] } : {}) };
    const i = info(), tone = [f.tone0.value, f.tone1.value].map((x, k) => (HEX_RE.test(x) ? x : DEFAULT_INFO.tone[k]));
    const days = c.days.length;
    const nextInfo = { ...i, tone, accent: HEX_RE.test(f.accent.value) ? f.accent.value : DEFAULT_INFO.accent, lema: d.description.slice(0, 300), para: f.para.value.trim().slice(0, 300),
      formato: [f.format.value, ...(days ? [daysTxt(days)] : [])], llevas: lines(f.llevas.value, 8, 160) };
    await run(async () => {
      let r = c.id ? await api.admin.updateEvent(c.id, body) : await api.admin.createEvent(body);
      r = await api.admin.setInfo(r.event.id, nextInfo);
      const isNew = !c.id; adopt(r); st.step = 1; loadTopics();
      if (isNew) toast(`<b>${esc(t("org.t.draft"))}</b><div class="text-[13px] text-mute">${esc(r.event.name)}</div>`, "pen");
    }, t("org.ok.saved"));
  }
  async function saveDays(f) {
    readDaysForm(f);
    const days = st.days.filter(Boolean), agenda = st.agenda.map((r) => r.map((x) => String(x).trim())).filter((r) => r[0] || r[1] || r[2]);
    const bad = !days.length ? t("org.v.days") : days.some((d, i) => i && d <= days[i - 1]) ? t("org.v.dayOrder") : agenda.some((r) => !r[0] || !r[1]) ? t("org.v.agenda") : "";
    if (bad) { fail(bad); return; }
    const lost = st.cur.sessions.filter((s) => s.day >= days.length).length;
    if (lost && st.ask !== "days") { st.ask = "days"; fail(tf("org.v.daysLost", lost)); return; }
    st.ask = null;
    const i = info(), fmt = i.formato.filter((x) => !/\d/.test(x));
    await run(async () => {
      const id = st.cur.id;
      await api.admin.setDays(id, days);
      await api.admin.setInfo(id, { ...i, agenda: agenda.map((r) => [r[0].slice(0, 40), r[1].slice(0, 80), r[2].slice(0, 200)]), formato: [...fmt, daysTxt(days.length)].slice(0, 6) });
      adopt(await api.admin.updateEvent(id, { dateLabel: dateLabelOf(days) }));
      st.step = 2;
    }, t("org.ok.saved"));
  }
  async function addSession(f) {
    const tags = st.topics.slice(0, TOPIC_MAX);
    const b = { day: +f.day.value, time: f.time.value, kind: f.kind.value, title: f.title.value.trim(), room: f.room.value.trim(), speaker: f.speaker.value.trim(), tags, tag: tags[0] || null };
    const bad = !/^\d{2}:\d{2}$/.test(b.time) ? t("org.v.time") : b.title.length < 3 ? t("org.v.title") : "";
    if (bad) { fail(bad); return; }
    await run(async () => { await api.admin.addSession(st.cur.id, b); adopt(await api.admin.getEvent(st.cur.id)); st.topics = []; }, tf("org.ok.session", b.title));
  }
  async function addSpeaker(f) {
    const name = f.name.value.trim(), style = f.avatar.value;
    if (name.length < 2) { fail(t("org.v.spkName")); return; }
    const b = { name, role: f.role.value.trim(), org: f.org.value.trim(), talk: f.talk.value.trim(), bio: f.bio.value.trim(), avatar: style ? ctx.makeAvatar(style, hashStr(name)) : null };
    await run(async () => { await api.admin.addSpeaker(st.cur.id, b); adopt(await api.admin.getEvent(st.cur.id)); }, tf("org.ok.speaker", name));
  }
  async function addMission(f) {
    const b = { type: f.type.value, title: f.title.value.trim(), condition: f.condition.value.trim(), xp: Math.round(+f.xp.value) };
    const bad = b.title.length < 3 ? t("org.v.title") : !(b.xp >= 10 && b.xp <= 500) ? t("org.v.xp") : "";
    if (bad) { fail(bad); return; }
    await run(async () => { await api.admin.addMission(st.cur.id, b); adopt(await api.admin.getEvent(st.cur.id)); }, tf("org.ok.mission", b.title));
  }
  async function setVenue(key) {
    const tpl = ctx.venueTemplates().find(([k]) => k === key);
    await run(async () => { adopt(await api.admin.setVenue(st.cur.id, tpl ? clone(tpl[2]) : null)); }, tpl ? tf("org.ok.venue", tpl[1]) : t("org.ok.noVenue"));
  }
  async function publish(on) {
    const ok = await run(async () => { adopt(on ? await api.admin.publish(st.cur.id) : await api.admin.unpublish(st.cur.id)); }, on ? t("org.ok.published") : t("org.ok.unpublished"));
    if (ok) { st.list = null; ctx.afterPublish(); if (on) toast(`<b>${esc(t("org.t.published"))}</b><div class="text-[13px] text-mute">${esc(st.cur.name)}</div>`, "check"); }
  }
  async function del(id) {
    if (st.ask !== "del:" + id) { st.ask = "del:" + id; rr(); setTimeout(() => { if (st.ask === "del:" + id) { st.ask = null; rr(); } }, 4000); return; }
    st.ask = null;
    const ok = await run(async () => { await api.admin.deleteEvent(id); st.list = (st.list || []).filter((e) => e.id !== id); }, t("org.ok.deleted"));
    if (ok) ctx.afterPublish();
  }
  const delChild = (fn, okText) => run(async () => { await fn(); adopt(await api.admin.getEvent(st.cur.id)); }, okText);

  function onClick(e) {
    const b = e.target.closest("[data-org]"); if (!b || b.disabled) return false;
    const k = b.dataset.org, v = b.dataset.v;
    if (k === "new") { startNew(); rr(); }
    else if (k === "edit") edit(v);
    else if (k === "scope") { if (st.scope !== v) { st.scope = v === "all" ? "all" : "mine"; st.list = null; st.ask = null; setMsg(null); rr(); loadList(); } }
    else if (k === "del") del(v);
    else if (k === "back") backToList();
    else if (k === "step") { if (ORG_STEPS[st.step] === "days") readDaysForm(b.closest("#orgCard").querySelector("[data-org-form=days]")); st.step = Math.max(0, Math.min(ORG_STEPS.length - 1, +v)); setMsg(null); st.ask = null; rr(); if (ORG_STEPS[st.step] === "sessions") loadTopics(); }
    else if (k === "dayAdd" || k === "dayDel" || k === "agAdd" || k === "agDel") {
      readDaysForm(b.closest("form"));
      if (k === "dayAdd") { const last = st.days[st.days.length - 1]; const n = last ? new Date(`${last}T12:00:00`) : new Date(); n.setDate(n.getDate() + (last ? 1 : 30)); st.days.push(n.toISOString().slice(0, 10)); }
      if (k === "dayDel") st.days.splice(+v, 1);
      if (k === "agAdd") st.agenda.push(["", "", ""]);
      if (k === "agDel") st.agenda.splice(+v, 1);
      rr();
    }
    else if (k === "sday") { st.sDay = +v; rr(); }
    else if (k === "sesDel") delChild(() => api.admin.deleteSession(st.cur.id, v), t("org.ok.removed"));
    else if (k === "spkDel") delChild(() => api.admin.deleteSpeaker(st.cur.id, v), t("org.ok.removed"));
    else if (k === "misDel") delChild(() => api.admin.deleteMission(st.cur.id, v), t("org.ok.removed"));
    else if (k === "venue") setVenue(v);
    else if (k === "publish") publish(true);
    else if (k === "unpublish") publish(false);
    else if (k === "explore") ctx.goExplore(st.cur.id);
    else if (k === "regs" || k === "rates" || k === "qr") openView(k, v);
    else if (k === "qrsvg") downloadQr(v);
    else if (k === "qrprint") printQr(v);
    else if (k === "vback") { clearPrint(); st.view = null; setMsg(null); rr(); loadList(); }
    else if (k === "page" && st.view) { st.view.offset = Math.max(0, st.view.offset + (+v) * REG_PAGE); loadView(); }
    else if (k === "csv") exportCsv();
    else if (k === "topicAdd") addTopic(v);
    else if (k === "topicDel") { st.topics.splice(+v, 1); paintTopics(true); }
    else return false;
    return true;
  }
  function onSubmit(e) {
    const f = e.target.closest("[data-org-form]"); if (!f) return false;
    e.preventDefault();
    const k = f.dataset.orgForm;
    // Enter en el buscador de temas agrega el tema (no envía la charla)
    const tq = document.activeElement && document.activeElement.id === "orgTopicQ" ? document.activeElement : null;
    if (k === "session" && tq) { if (tq.value.trim()) addTopic(tq.value); return true; }
    if (k === "details") saveDetails(f);
    else if (k === "days") saveDays(f);
    else if (k === "session") addSession(f);
    else if (k === "speaker") addSpeaker(f);
    else if (k === "mission") addMission(f);
    return true;
  }
  /* Vista previa de la portada mientras se eligen los colores */
  function onInput(e) {
    if (e.target.closest("[data-org-form]")) st.dirty = true;
    if (e.target.id === "orgTopicQ") { paintTopics(true); return true; }
    const f = e.target.closest("[data-org-form=details]"); if (!f) return false;
    const p = f.querySelector("#orgCoverPrev");
    if (p && ["tone0", "tone1", "accent", "name"].includes(e.target.name)) {
      p.style.setProperty("--a", f.tone0.value); p.style.setProperty("--b", f.tone1.value); p.style.setProperty("--c", f.accent.value);
      p.textContent = (f.name.value.trim() || "K").slice(0, 1).toUpperCase();
    }
    return true;
  }
  /* Nueva sesión de otra cuenta o rol retirado: olvidar lo cargado */
  function reset() { Object.assign(st, { list: null, loading: false, cur: null, step: 0, busy: false, msg: null, ask: null, days: null, agenda: null, sDay: 0, dirty: false, scope: "mine", view: null, topics: [] }); }

  return { html, open, startNew, onClick, onSubmit, onInput, reset, get editing() { return !!st.cur || !!st.view; }, get dirty() { return st.dirty; } };
}
