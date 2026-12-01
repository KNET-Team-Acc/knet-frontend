/**
 * Código de check-in de una sesión (knet-frontend#69, knet-backend#44).
 * - Eventos del panel (hosted): el cartel de la sala lleva el QR firmado y estático del servidor,
 *   `knetc1.<evento:día:slot>.<firma>` (GET /api/admin/events/:id/checkin-codes). La app no puede comprobar la
 *   firma (es del servidor), pero sí que el código sea el de la charla; el token se envía a POST /api/me/checkins.
 * - Eventos del catálogo (agenda recomendada por la IA): no tienen QR oficial; se mantiene el formato sin firma
 *   `knet:checkin:<código>` o una URL con `#checkin=<código>` (también `?checkin=` / `&checkin=`), igual que el tag NFC.
 */
const CODE = "([a-z0-9]{1,24}:\\d{1,2}:\\d{1,2})";
const PLAIN_RE = new RegExp(`(?:knet:checkin:|[#?&]checkin=)${CODE}(?![\\w:])`, "i");
const SIGNED_RE = new RegExp(`^knetc1\\.${CODE}\\.([A-Za-z0-9_-]{43})$`);

/** Texto leído (QR o NFC) → { code, token } (token = QR firmado tal cual, o null) o null si no es de check-in */
export function readCheckin(text) {
  const s = String(text ?? "").trim();
  const signed = SIGNED_RE.exec(s);
  if (signed) return { code: signed[1], token: s };
  const m = PLAIN_RE.exec(s);
  return m ? { code: m[1].toLowerCase(), token: null } : null;
}

/** Solo el código de la sesión (null si no es un código de check-in de KNET) */
export const checkinCode = (text) => readCheckin(text)?.code ?? null;

/** Contenido sin firma (catálogo y pruebas); el de los eventos del panel lo da el servidor */
export const checkinPayload = (code) => `knet:checkin:${code}`;

const evOf = (code) => String(code).split(":")[0];

/**
 * ¿El texto escaneado sirve para hacer check-in en `sessionId`? `hosted` = la charla es de un evento del panel.
 * → { ok: true, code, token }
 *   | { ok: false, reason: "other", code } (otra charla del mismo evento) | { ok: false, reason: "event", code } (otro evento)
 *   | { ok: false, reason: "unsigned" } (evento del panel sin el QR firmado) | { ok: false, reason: "catalog" } (QR firmado en el catálogo)
 *   | { ok: false, reason: "conn" } (QR de conexión de un asistente) | { ok: false, reason: "foreign" } (no es de KNET)
 */
export function matchCheckin(text, sessionId, { hosted = false } = {}) {
  const r = readCheckin(text), id = String(sessionId).toLowerCase();
  if (!r) return { ok: false, reason: /^knet1\./.test(String(text ?? "").trim()) ? "conn" : "foreign" };
  if (r.code !== id) return { ok: false, reason: evOf(r.code) === evOf(id) ? "other" : "event", code: r.code };
  if (hosted && !r.token) return { ok: false, reason: "unsigned" };
  if (!hosted && r.token) return { ok: false, reason: "catalog" };
  return { ok: true, code: r.code, token: r.token };
}

/** Códigos de error de POST /api/me/checkins que significan «este QR no vale para esta charla» (knet-backend#44) */
export const CHECKIN_REJECTS = ["checkin_token_required", "invalid_checkin", "wrong_session", "wrong_event"];
