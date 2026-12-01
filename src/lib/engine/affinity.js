/**
 * Afinidad y progreso (knet-frontend#70): lógica pura, sin DOM ni estado del motor (la envuelve knetApp.js).
 *
 * - personAffinity(me, peer): afinidad bruta (20–97) entre tu perfil y otra persona con sus datos reales
 *   (intereses en común, lo que busca, industria, rol). Determinística: misma entrada → mismo valor.
 * - missionAffinity(base, peer, me, mission): afinidad de esa persona para una misión grupal (sus temas).
 * - rankDistinct(raws): porcentajes enteros distintos para una lista que se muestra junta (como simRank).
 * - groupProgress(state, goal): avance real de una misión grupal (miembros que completaron / objetivo).
 */

/** Hash FNV-1a de 32 bits (el mismo que usa el motor para el color de las iniciales) */
export const hash32 = (t) => { let h = 2166136261; for (const c of String(t)) { h ^= c.charCodeAt(0); h = Math.imul(h, 16777619); } return h >>> 0; };

/** Texto comparable: minúsculas, sin tildes ni espacios sobrantes */
export const normTxt = (s) => String(s ?? "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/\s+/g, " ").trim();

const list = (x) => (Array.isArray(x) ? x.filter((v) => typeof v === "string" && v.trim()) : []);

/** Elementos de `a` que también están en `b` (sin distinguir mayúsculas ni tildes; sin repetir) */
export function overlap(a, b) {
  const set = new Set(list(b).map(normTxt)), out = [], seen = new Set();
  list(a).forEach((x) => { const k = normTxt(x); if (set.has(k) && !seen.has(k)) { seen.add(k); out.push(x); } });
  return out;
}

/** Desempate determinístico en [0, span): distingue a dos personas con datos idénticos sin inventar afinidad */
export const tieBreak = (salt, span = 3) => (hash32(salt) % 1000) / 1000 * span;

const DECIDER = /\b(ceo|cto|cio|cdo|coo|cfo|vp|head|director|directora|founder|fundador|fundadora|lider|gerente|chief|socio|socia|partner|jefe|jefa)\b/;
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));

/**
 * Afinidad bruta (20–97) con otra persona.
 * me = { key, ind, interests, seniority }; peer = { key, ind, interests, likes, goal, headline }.
 * Pesos: cuánto de tus intereses comparte (hasta +32), cuánto de los suyos son tuyos (hasta +12), misma industria (+8),
 * lo que busca toca tus intereses (+5), le interesa algo tuyo (+3), rol de decisión (+3) y desempate por persona (0–3).
 */
export function personAffinity(me = {}, peer = {}) {
  const mine = list(me.interests), theirs = list(peer.interests), common = overlap(mine, theirs);
  const cover = mine.length ? common.length / mine.length : 0, focus = theirs.length ? common.length / theirs.length : 0;
  const goal = normTxt(peer.goal), goalHit = !!goal && mine.some((x) => goal.includes(normTxt(x)));
  const likesHit = overlap(mine, peer.likes).length > 0;
  const sameInd = !!me.ind && !!peer.ind && me.ind === peer.ind;
  const decider = DECIDER.test(normTxt(peer.headline));
  const raw = 34 + 32 * cover + 12 * focus + (sameInd ? 8 : 0) + (goalHit ? 5 : 0) + (likesHit ? 3 : 0) + (decider ? 3 : 0)
    + tieBreak(`${me.key || me.ind || ""}|${peer.key || peer.name || ""}`);
  return { raw: clamp(raw, 20, 97), common, sameInd, goalHit };
}

/**
 * Afinidad (15–98) de una persona para una misión grupal: parte de su afinidad contigo (72 %) y suma
 * los temas de la misión que domina (hasta +20) y si ambos comparten un tema de la misión (+6).
 * Así la misma persona muestra un porcentaje distinto en cada misión.
 */
export function missionAffinity(base, peer = {}, me = {}, mission = {}) {
  const tags = list(mission.tags), fit = overlap(list(peer.interests), tags), both = overlap(fit, list(me.interests));
  const raw = 0.72 * (Number.isFinite(base) ? base : 50) + 20 * Math.min(1, fit.length / 2) + (both.length ? 6 : 0)
    + tieBreak(`${mission.id || ""}|${peer.key || peer.name || ""}`, 2);
  return { raw: clamp(raw, 15, 98), fit, both };
}

/**
 * Porcentajes enteros distintos para valores que se muestran juntos, en el mismo orden de entrada:
 * el más alto conserva su redondeo y, si dos redondean igual, el de menor afinidad baja un punto.
 */
export function rankDistinct(raws) {
  const idx = raws.map((r, i) => ({ r: Number.isFinite(r) ? r : 0, i })).sort((a, b) => b.r - a.r || a.i - b.i);
  const out = new Array(raws.length);
  let prev = 101;
  idx.forEach(({ r, i }) => { prev = Math.max(1, Math.min(Math.round(r), prev - 1)); out[i] = prev; });
  return out;
}

/**
 * Avance real de una misión grupal: miembros que la completaron / objetivo de la misión, acotado a 0–100 %.
 * state = { status, doneBy: [claves] } (status "done" = todos completaron). goal = miembros que pide la misión.
 */
export function groupProgress(state, goal = 2) {
  const g = Math.max(1, Math.floor(Number(goal)) || 1), x = state || {};
  const done = x.status === "done" ? g : Math.min(g, new Set(list(x.doneBy)).size);
  return { done, goal: g, pct: clamp(Math.round((done / g) * 100), 0, 100) };
}
