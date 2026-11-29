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

/** Afinidad 52–97 % entre un evento y una industria: temas en común (+14 c/u) y si el evento es de esa industria (+12) */
export function simAff(ev, ind) {
  const mine = IND_INTERESTS[ind] || [], overlap = (ev.tags || []).filter((x) => mine.includes(x)), inInd = (ev.ind || []).includes(ind);
  return { score: Math.min(97, 52 + overlap.length * 14 + (inInd ? 12 : 0)), overlap, inInd };
}

const simDays = (ev) => ((ev.days || EV_DAYS[ev.id] || []).length ? 1 : 0);

/** Eventos abiertos (sin nivel mínimo ni demo) de más a menos afín; empate → con días confirmados → orden del catálogo */
export function simRank(events, ind) {
  return events.filter((e) => !e.lvl && !e.demo).map((ev, i) => ({ ev, a: simAff(ev, ind), i }))
    .sort((x, y) => y.a.score - x.a.score || simDays(y.ev) - simDays(x.ev) || x.i - y.i);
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
