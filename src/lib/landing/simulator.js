/**
 * «Vista previa de tu evento» de la landing (#demo): lógica pura del simulador, sin DOM (knet-frontend#22).
 * Solo datos reales del catálogo (EVENTS / EV_INFO de src/data/events.js): sin charlas, salas ni cargos inventados.
 * Textos con clave sim.* en I18N (src/data/navigation.js). La pinta src/components/landing/SimulatorSection.jsx.
 */
import { I18N } from "@/data/navigation.js";
import { IND_INTERESTS } from "@/data/industries.js";
import { EV_DAYS } from "@/data/events.js";

export const SIM_VIEWS = ["evento", "formato", "misiones", "concierge"];
export const SIM_OBJ = { aprender: "sim.objAprender", negocios: "sim.objNegocios", talento: "sim.objTalento" };
export const SIM_TAKE = { aprender: 0, negocios: 1, talento: 1 }; // qué punto de «Lo que te llevas» resalta cada objetivo
export const SIM_M = [["qr", "sim.m1", "sim.m1s", 100], ["users", "sim.m2", "sim.m2s", 200], ["star", "sim.m3", "sim.m3s", 80]];

/** Texto con clave en el idioma `lang`, con {0}, {1}… reemplazados (los argumentos ya vienen escapados si son HTML) */
export const st = (lang, k, ...a) => String(I18N[lang]?.[k] ?? I18N.es[k] ?? k).replace(/\{(\d+)\}/g, (_, i) => (a[+i] ?? ""));
export const sEsc = (x) => String(x ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
/** Cada dato del catálogo en su propio nodo, para que el traductor en vivo lo encuentre */
export const sp = (x) => `<span>${sEsc(x)}</span>`;
export const simUrl = (u) => (typeof u === "string" && /^https?:\/\//i.test(u) ? u : "");
export const level = (xp) => Math.floor(xp / 500) + 1;
export const fmt = (n) => n.toLocaleString("es-CO");

/** Máximo de intereses que se pueden marcar en el simulador (como en el perfil) */
export const SIM_MAX_INTS = 5;
/** Temas del catálogo que pesan más según el objetivo elegido */
export const SIM_OBJ_TAGS = {
  aprender: ["Agentes de IA", "RAG", "MCP", "IA explicable", "Gemelos digitales", "Datos"],
  negocios: ["Open Finance", "Métricas de valor", "Escalar IA", "Transición energética", "Cloud"],
  talento: ["Gestión del cambio", "Gobierno de datos", "Datos", "Escalar IA"],
};

const openEvents = (events) => events.filter((e) => !e.lvl && !e.demo);
const simDays = (ev) => ((ev.days || EV_DAYS[ev.id] || []).length ? 1 : 0);
/** Perfil del simulador: { ind, obj, interests }; un texto = solo la industria con sus intereses de siempre */
const simProfile = (p) => (typeof p === "string" ? { ind: p, interests: IND_INTERESTS[p] || [] } : { interests: [], ...p });

/** Intereses que ofrece el simulador: primero los de la industria y luego los temas del catálogo, sin repetir */
export function simInterests(events, ind) {
  const out = [];
  [...(IND_INTERESTS[ind] || []), ...openEvents(events).flatMap((e) => e.tags || [])].forEach((x) => { if (x && !out.includes(x)) out.push(x); });
  return out;
}

/**
 * Afinidad bruta (40–98) de un evento con el perfil (knet-frontend#63):
 * cuántos de tus intereses cubre (hasta +38), cuánto del evento es de tu interés (hasta +14),
 * si es de tu industria (+8, hasta +4 más cuanto más central sea), temas de tu objetivo (+2 c/u, máx. 2)
 * y si tiene días confirmados (+1,5).
 */
export function simAff(ev, profile) {
  const { ind, obj, interests } = simProfile(profile);
  const tags = ev.tags || [], overlap = tags.filter((x) => interests.includes(x));
  const inds = ev.ind || [], at = inds.indexOf(ind), inInd = at >= 0;
  const cover = interests.length ? overlap.length / interests.length : 0, focus = tags.length ? overlap.length / tags.length : 0;
  const objHits = Math.min(2, tags.filter((x) => (SIM_OBJ_TAGS[obj] || []).includes(x)).length);
  const raw = 40 + 38 * cover + 14 * focus + (inInd ? 8 + 4 * (1 - at / inds.length) : 0) + objHits * 2 + simDays(ev) * 1.5;
  return { raw: Math.min(98, raw), overlap, inInd };
}

/**
 * Eventos abiertos (sin nivel mínimo ni demo) de más a menos afín; empate → con días confirmados → orden del catálogo.
 * Cada evento recibe un porcentaje entero distinto (`a.score`): si dos redondean igual, el de abajo baja un punto.
 */
export function simRank(events, profile) {
  const list = openEvents(events).map((ev, i) => ({ ev, a: simAff(ev, profile), i }))
    .sort((x, y) => y.a.raw - x.a.raw || simDays(y.ev) - simDays(x.ev) || x.i - y.i);
  let prev = 100;
  list.forEach((r) => { prev = Math.max(1, Math.min(Math.round(r.a.raw), prev - 1)); r.a.score = prev; });
  return list;
}

/** Respuesta del concierge de ejemplo (HTML con los datos escapados): 0 = cuándo y dónde, 1 = para quién, 2 = otro evento */
export function simAnswer(lang, list, evId, evInfo, i) {
  const top = list.find((x) => x.ev.id === evId) || list[0]; if (!top) return st(lang, "sim.empty");
  const ev = top.ev, I = evInfo[ev.id] || {}, nx = list.find((x) => x.ev.id !== ev.id);
  return [
    st(lang, "sim.a1", sp(ev.name), sp(ev.venue), sp(ev.date)),
    st(lang, "sim.a2", sp(I.para || ev.desc)),
    nx ? st(lang, "sim.a3", sp(nx.ev.name), sp(nx.ev.city), sp(nx.ev.date), nx.a.score) : st(lang, "sim.a3none"),
  ][i];
}

/** Iniciales del recuadro del evento (2 palabras) */
export const evInitials = (name) => String(name || "").split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0]).join("").toUpperCase();
