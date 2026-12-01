/**
 * QR de check-in de las charlas para imprimir (knet-frontend#107). El contenido es el token firmado y estático de
 * knet-backend#44 (`knetc1.<evento:día:slot>.<firma>`, de GET /api/admin/events/:id/checkin-codes), el mismo que
 * reconoce el escáner de la Agenda (checkin-code.js). Funciones puras: sin DOM, para el panel y las pruebas.
 */
import qrcode from "qrcode-generator";

const escXml = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);

/**
 * SVG autónomo (con xmlns: sirve para incrustarlo y para descargarlo) del QR de `text`.
 * Corrección de errores Q (aguanta un cartel algo gastado), zona silenciosa de 4 módulos, negro sobre blanco.
 */
export function qrSvg(text, { label = "", cls = "org-qr-svg" } = {}) {
  const q = qrcode(0, "Q"); q.addData(String(text)); q.make();
  const n = q.getModuleCount(); let d = "";
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (q.isDark(y, x)) d += `M${x} ${y}h1v1h-1z`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="-4 -4 ${n + 8} ${n + 8}" class="${escXml(cls)}" role="img" aria-label="${escXml(label)}" shape-rendering="crispEdges">`
    + `<rect x="-4" y="-4" width="${n + 8}" height="${n + 8}" fill="#FFFFFF"/><path d="${d}" fill="#000000"/></svg>`;
}

/** Nombre del archivo descargado: qr-checkin-<evento>-<día>-<slot>.svg (sin «:», que Windows no admite) */
export const qrFileName = (code) => `qr-checkin-${String(code).replace(/[^a-z0-9]+/gi, "-")}.svg`;

/** Charlas de checkin-codes agrupadas por día y en orden de hora → [{ day, sessions }] */
export function byDay(sessions) {
  const days = new Map();
  [...(sessions || [])].sort((a, b) => a.day - b.day || String(a.time).localeCompare(String(b.time)) || a.slot - b.slot)
    .forEach((s) => { if (!days.has(s.day)) days.set(s.day, []); days.get(s.day).push(s); });
  return [...days].map(([day, list]) => ({ day, sessions: list }));
}
