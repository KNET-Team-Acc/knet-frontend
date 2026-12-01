/**
 * Lógica pura del chat del AI Concierge (Experiencia 05). La usa el motor (knetApp.js) y la prueba
 * concierge-core.test.js. Sin DOM ni estado global.
 *
 *  - Conversación por evento: cada mensaje de A.chat lleva `ev` (id del evento activo al preguntar, null = sin evento).
 *    Los mensajes anteriores a este cambio no tienen `ev` y se ven en todos los eventos hasta que se borren.
 *  - Historial para la IA: solo pares pregunta → respuesta del servidor (`srv`) del mismo evento; nunca las respuestas
 *    del Concierge local ni las que tengan frases de auto-corrección (eran las que provocaban «te debo una corrección»).
 *  - «Nueva conversación»: borra la conversación del evento activo y recuerda cuándo (`cleared`), para que el sync no
 *    la traiga de vuelta del servidor aunque el DELETE no haya llegado.
 */

/** Frases de auto-corrección o disculpa (ES y EN), las mismas que filtra knet-backend (concierge-guard.js) */
export const SELF_CORRECTION = [
  /te\s+debo\s+una\s+correcci[oó]n/i,
  /\b(me|nos)\s+equivoqu[eé]/i,
  /\bestaba\s+(equivocad[oa]|errad[oa])/i,
  /\b(mi|la)\s+respuesta\s+anterior\b/i,
  /\bmis\s+respuestas\s+anteriores\b/i,
  /\b(antes|anteriormente)\s+(te\s+)?(dije|indiqu[eé]|mencion[eé]|respond[ií])/i,
  /\binvent[eé](?![a-záéíóúñ])/i,
  /\bdatos\s+inventados\b/i,
  /\bdisculp(a|e|en|as)\b/i,
  /\b(pido|ofrezco)\s+(perd[oó]n|disculpas)/i,
  /\blo\s+siento\b/i,
  /\bperd[oó]n\s+por\b/i,
  /\bcorrijo\b/i,
  /\bcorrecci[oó]n:/i,
  /\bsorry\b/i,
  /\bapolog(y|ies|ize|ise)\b/i,
  /\bi\s+owe\s+you\s+a\s+correction\b/i,
  /\b(my|the)\s+(previous|earlier|last)\s+(answer|response|reply|message)\b/i,
  /\bi\s+(made\s+up|invented|fabricated)\b/i,
];

export const hasSelfCorrection = (text) => SELF_CORRECTION.some((re) => re.test(String(text ?? "")));

/** Clave del evento de una conversación ("" = sin evento) */
export const chatKey = (ev) => (ev == null ? "" : String(ev));

/** ¿El mensaje pertenece a la conversación del evento `ev`? (los mensajes sin `ev`, anteriores, se ven en todas) */
export const inChat = (m, ev) => !!m && (!("ev" in m) || chatKey(m.ev) === chatKey(ev));

/** Mensajes de la conversación del evento activo, en orden */
export const visibleChat = (chat, ev) => (Array.isArray(chat) ? chat : []).filter((m) => inChat(m, ev));

/** A.chat sin la conversación del evento `ev` (lo que hace «Nueva conversación») */
export const clearChat = (chat, ev) => (Array.isArray(chat) ? chat : []).filter((m) => !inChat(m, ev));

/**
 * Historial que se envía a POST /api/ai/chat: pares completos (pregunta del usuario + respuesta del servidor) de la
 * conversación del evento, sin respuestas locales ni auto-correcciones; los últimos `maxMsgs` mensajes.
 * `plain(m)` = texto plano del mensaje (el motor quita el HTML).
 */
export function buildHistory(chat, ev, plain, maxMsgs = 8) {
  const list = visibleChat(chat, ev);
  const out = [];
  for (let i = 0; i < list.length - 1; i++) {
    const q = list[i], a = list[i + 1];
    if (q.who !== "me" || a.who === "me") continue;
    i++;
    if (!a.srv) continue; // respuesta del Concierge local (sin conexión): no es contexto válido para la IA
    const qt = String(plain(q) || "").slice(0, 2000), at = String(plain(a) || "").slice(0, 2000);
    if (!qt || !at || hasSelfCorrection(at)) continue;
    out.push({ role: "user", content: qt }, { role: "assistant", content: at });
  }
  const max = Math.max(0, maxMsgs - (maxMsgs % 2));
  return max ? out.slice(-max) : [];
}

/** ¿El mensaje del servidor es anterior al último «Nueva conversación» de su evento? (no debe volver con el sync) */
export const clearedBefore = (cleared, eventId, at) => {
  const t = (cleared || {})[chatKey(eventId)];
  return !!t && (Date.parse(at) || 0) <= t;
};
