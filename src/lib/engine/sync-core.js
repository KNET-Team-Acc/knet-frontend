/**
 * Lógica pura de la sincronización del motor (knetApp.js), separada para poder probarla con Vitest
 * (knet-frontend#22). Las funciones reciben el estado `A` del motor (o un getter, si el motor puede
 * reemplazarlo mientras esperan) y no tocan el DOM ni la API: el motor se encarga de guardar y pintar.
 *
 *  - Cola offline `A.outbox`: queueOp() / flushQueue()
 *  - XP híbrida (`A.xp = xpServidor + A.xpLocal`, `A.xpSynced`): moveXp() / adoptServerAction()
 *  - Cadena de consentimientos (SHA-256 encadenado): sha256() / verifyChain()
 *  - Persistencia en el servidor (knet-backend#19): notifPayload() / mergeNotifs() (centro de notificaciones) y
 *    mergeChat() (historial del AI Concierge)
 */

/* ---------- Cola offline ---------- */

/** Encola `op`; si ya hay una del mismo tipo e id, se reemplaza y pasa al final (gana la última) */
export function queueOp(A, op) {
  A.outbox = (A.outbox || []).filter((o) => !(o.t === op.t && o.id === op.id)).concat([op]);
  return A.outbox;
}

/**
 * Reenvía la cola en orden. Cada operación sale de la cola al terminar, haya ido bien o no;
 * un error de red (`isOffline`) detiene el envío y deja esa operación y las siguientes para el próximo intento.
 * `getA` = estado actual del motor (se vuelve a leer en cada paso: el envío puede tardar).
 * hooks.onDrop(op, error): el servidor la rechazó (se descarta). hooks.onStep(): tras cada operación (p. ej. guardar).
 */
export async function flushQueue(getA, send, isOffline, { onDrop, onStep } = {}) {
  for (const op of (getA().outbox || []).slice()) {
    try { await send(op); }
    catch (e) { if (isOffline(e)) throw e; if (onDrop) onDrop(op, e); }
    const A = getA();
    A.outbox = (A.outbox || []).filter((o) => o !== op);
    if (onStep) onStep();
  }
}

/* ---------- XP híbrida ---------- */

const synced = (A, key) => (A.xpSynced ||= []).includes(key);

/**
 * La acción `key` ya cuenta en el servidor: sus `amount` XP salen de `xpLocal` una sola vez.
 * `serverXp` = total real del servidor si se conoce (si no, el próximo sync lo corrige).
 */
export function moveXp(A, key, amount, serverXp) {
  if (!synced(A, key)) { A.xpSynced.push(key); A.xpLocal = Math.max(0, (A.xpLocal || 0) - amount); }
  if (typeof serverXp === "number") A.xp = serverXp + A.xpLocal;
}

/** El servidor ya tenía la acción: si también es local, su XP local sobra; si no, solo se marca */
export function adoptServerAction(A, key, amount, isLocal) {
  if (isLocal) moveXp(A, key, amount, null);
  else if (!synced(A, key)) A.xpSynced.push(key);
}

/* ---------- Cadena de consentimientos ---------- */

/** SHA-256 en hexadecimal (Web Crypto). Sin crypto.subtle (contexto no seguro): "no-disponible" */
export async function sha256(t) {
  try {
    const b = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(t));
    return [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, "0")).join("");
  } catch {
    return "no-disponible";
  }
}

/**
 * ¿La cadena está íntegra? Cada registro guarda su `hash` (del registro sin los campos que se escriben
 * después: hash, almacenamiento, errorServidor, api, _cuenta) y el `hashAnterior` del registro previo.
 */
export async function verifyChain(evts) {
  let prevHash = null, ok = true;
  for (const r of evts) {
    // eslint-disable-next-line no-unused-vars
    const { hash, almacenamiento, errorServidor, api: _mark, _cuenta, ...rest } = r;
    const calc = await sha256(JSON.stringify(rest));
    if (calc !== hash || (prevHash && r.hashAnterior !== prevHash)) ok = false;
    prevHash = hash;
  }
  return ok;
}

/* ---------- Persistencia del panel en el servidor (knet-backend#19) ---------- */

// Campos propios de una notificación del motor; el resto (p. ej. { hid, done } de las encuestas) va en `data`
const NOTIF_KEYS = ["id", "type", "title", "sub", "at", "read", "sv"];

/** Notificación local (A.notifs[i]) → item de POST /api/me/notifications */
export function notifPayload(n) {
  const data = Object.fromEntries(Object.entries(n).filter(([k, v]) => !NOTIF_KEYS.includes(k) && v !== undefined));
  return { id: String(n.id), type: n.type, title: String(n.title || "").slice(0, 200) || "KNET", sub: String(n.sub || "").slice(0, 300), data, read: !!n.read, at: n.at };
}

/**
 * Une las notificaciones del servidor con las locales (A.notifs). Las del servidor quedan marcadas `sv`;
 * leída en cualquier lado = leída. Una local `sv` que ya no está en el servidor se borró en otro dispositivo
 * (solo se descarta si la lista del servidor no está recortada, es decir, si trae menos de `max`, y no es
 * `partial`: una notificación suelta del SSE). Devuelve la lista nueva, de la más reciente a la más antigua,
 * con `max` como tope.
 */
export function mergeNotifs(local, server, { max = 40, partial = false } = {}) {
  const byId = new Map((local || []).map((n) => [n.id, n]));
  const srvIds = new Set();
  for (const s of server || []) {
    if (!s || typeof s.id !== "string") continue;
    srvIds.add(s.id);
    const cur = byId.get(s.id);
    if (cur) { cur.sv = true; if (s.read) cur.read = true; continue; }
    const data = s.data && typeof s.data === "object" ? s.data : {};
    byId.set(s.id, { ...data, id: s.id, type: s.type, title: s.title, sub: s.sub || "", at: Number(s.at) || Date.now(), read: !!s.read, sv: true });
  }
  const complete = !partial && (server || []).length < max;
  return [...byId.values()].filter((n) => !(complete && n.sv && !srvIds.has(n.id))).sort((a, b) => (b.at || 0) - (a.at || 0)).slice(0, max);
}

/**
 * Une el historial del Concierge del servidor con el chat local (A.chat). Los mensajes locales con `sid` son
 * copias de los del servidor: se reemplazan por la versión del servidor (o se quitan si allí ya no están).
 * Los locales sin `sid` (saludo, respuestas del Concierge local sin conexión) se conservan. Orden por `at`.
 * toLocal(m) convierte un mensaje del servidor al formato de A.chat ({ who, html, src? }).
 * skip(m) (opcional) descarta mensajes del servidor (p. ej. los de una conversación borrada con «Nueva conversación»).
 */
export function mergeChat(local, server, toLocal, max = 40, skip = null) {
  const srv = (server || []).filter((m) => m && m.id != null && (m.role === "user" || m.role === "assistant") && !(skip && skip(m)));
  const kept = (local || []).filter((m) => m.sid == null);
  const fromSrv = srv.map((m, i) => ({ ...toLocal(m), sid: m.id, at: Date.parse(m.at) || 0, ord: i }));
  return kept.map((m, i) => ({ ...m, ord: -1000 + i })).concat(fromSrv)
    .sort((a, b) => (a.at || 0) - (b.at || 0) || a.ord - b.ord).slice(-max).map(({ ord, ...m }) => m); // eslint-disable-line no-unused-vars
}
