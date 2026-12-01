/**
 * Reglas de la foto de perfil (knet-frontend#40, #99). Lógica pura, sin DOM: la usa el motor (`photoFromFile`)
 * para validar el archivo antes de decodificarlo, y la prueban `photo-rules.test.js`.
 *  - Entrada: JPEG, PNG, WebP, GIF, HEIC/HEIF (lo que el navegador sepa decodificar) de hasta 25 MB.
 *  - Salida: recorte cuadrado de PHOTO_SIDE px en WebP o JPEG de hasta PHOTO_MAX bytes (límite del servidor).
 */
export const PHOTO_SIDE = 256;
export const PHOTO_MAX = 40960;
export const PHOTO_FILE_MAX = 25 * 1024 * 1024;
export const PHOTO_ACCEPT = "image/jpeg,image/png,image/webp,image/gif,image/heic,image/heif";
const TYPES = new Set(PHOTO_ACCEPT.split(","));
const EXT = /\.(jpe?g|png|webp|gif|heic|heif)$/i;

/** Error del archivo elegido antes de leerlo: "type" | "size" | "empty", o null si se puede intentar */
export function photoFileError(file) {
  if (!file) return "type";
  const type = String(file.type || "").toLowerCase();
  // Algunos navegadores no informan el tipo de HEIC: entonces se acepta por la extensión
  if (type ? !TYPES.has(type) : !EXT.test(String(file.name || ""))) return "type";
  if (!(file.size > 0)) return "empty";
  if (file.size > PHOTO_FILE_MAX) return "size";
  return null;
}

/** Recorte centrado al cuadrado mayor: [sx, sy, lado] del origen para drawImage */
export function squareCrop(w, h) {
  if (!(w > 0) || !(h > 0)) return null;
  const side = Math.min(w, h);
  return [(w - side) / 2, (h - side) / 2, side];
}

/** ¿Es una foto ya preparada (data URL WebP/JPEG en base64) que se puede guardar y subir? */
export const PHOTO_DATA = /^data:image\/(webp|jpeg);base64,[A-Za-z0-9+/=]+$/;
export const isPhotoData = (u) => typeof u === "string" && PHOTO_DATA.test(u);
