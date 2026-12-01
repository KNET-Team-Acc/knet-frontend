import { expect } from "@playwright/test";

/** Cámara y BarcodeDetector falsos (en la página ya cargada): el detector devuelve window.__qrValue */
function fakeCameraNow() {
  navigator.mediaDevices.getUserMedia = async () => { const c = document.createElement("canvas"); c.width = c.height = 64; c.getContext("2d").fillRect(0, 0, 64, 64); return c.captureStream(5); };
  window.BarcodeDetector = class { static async getSupportedFormats() { return ["qr_code"]; } async detect() { return window.__qrValue ? [{ rawValue: window.__qrValue }] : []; } };
}

/** Igual, pero antes de cada carga de la página */
export const fakeCamera = (page) => page.addInitScript(fakeCameraNow);
/** La cámara falsa en la página ya cargada (p. ej. contra el backend real, sin recargar) */
export const fakeCameraInPage = (page) => page.evaluate(fakeCameraNow);

/** Muestra `value` a la cámara falsa (null = nada a la vista) */
export const showQr = (page, value) => page.evaluate((v) => { window.__qrValue = v; }, value);

/**
 * Check-in por escaneo (knet-frontend#69): pulsa el botón «Check-in» de la sesión y la cámara falsa lee el QR
 * de esa misma sesión. Por defecto, el formato sin firma de los eventos del catálogo («knet:checkin:<código>»);
 * en una charla de un evento del panel pasa `qr` = su token firmado (knetc1.…, knet-backend#44).
 * Sirve contra la API simulada y contra knet-backend.
 */
export async function checkinByScan(page, btn, { qr } = {}) {
  const code = await btn.getAttribute("data-v");
  await page.evaluate(fakeCameraNow);
  await showQr(page, qr || `knet:checkin:${code}`);
  await btn.click();
  await expect(page.locator("#m-qrscan")).toBeHidden();
  await showQr(page, null);
  return code;
}
