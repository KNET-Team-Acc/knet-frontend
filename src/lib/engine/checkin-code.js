/**
 * Código de check-in de una sesión (knet-frontend#69). El QR o el tag NFC de la sala lleva el código de la sesión
 * (`evento:día:slot`, el mismo `sessionCode` que acepta POST /api/me/checkins) como texto `knet:checkin:<código>`
 * o como URL con `#checkin=<código>` (también `?checkin=` / `&checkin=`).
 */
const CODE_RE = /(?:knet:checkin:|[#?&]checkin=)([a-z0-9]{1,24}:\d{1,2}:\d{1,2})(?![\w:])/i;

/** Texto leído (QR o NFC) → código de sesión en minúsculas, o null si no es un código de check-in de KNET */
export function checkinCode(text) {
  const m = CODE_RE.exec(String(text ?? ""));
  return m ? m[1].toLowerCase() : null;
}

/** Contenido que debe llevar el QR / tag de una sesión */
export const checkinPayload = (code) => `knet:checkin:${code}`;

/**
 * ¿El texto escaneado es el de la sesión `sessionId`?
 * → { ok: true, code } | { ok: false, reason: "other", code } (es de otra sesión)
 *   | { ok: false, reason: "conn" } (QR de conexión de un asistente) | { ok: false, reason: "foreign" } (no es de KNET)
 */
export function matchCheckin(text, sessionId) {
  const code = checkinCode(text);
  if (code) return code === String(sessionId).toLowerCase() ? { ok: true, code } : { ok: false, reason: "other", code };
  return { ok: false, reason: /^knet1\./.test(String(text ?? "")) ? "conn" : "foreign" };
}
