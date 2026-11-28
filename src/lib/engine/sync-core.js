/**
 * Lógica pura de la sincronización del motor (knetApp.js), separada para poder probarla con Vitest
 * (knet-frontend#22). Las funciones reciben el estado `A` del motor (o un getter, si el motor puede
 * reemplazarlo mientras esperan) y no tocan el DOM ni la API: el motor se encarga de guardar y pintar.
 *
 *  - Cola offline `A.outbox`: queueOp() / flushQueue()
 *  - XP híbrida (`A.xp = xpServidor + A.xpLocal`, `A.xpSynced`): moveXp() / adoptServerAction()
 *  - Cadena de consentimientos (SHA-256 encadenado): sha256() / verifyChain()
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
