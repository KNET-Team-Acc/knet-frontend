import { test, expect } from "@playwright/test";
import { installMockApi, seedSession, engineState } from "./support/mock-api.js";
import { fakeCamera, showQr } from "./support/camera.js";

/**
 * Check-in por escaneo en la Agenda (knet-frontend#69): un clic en «Check-in» abre la cámara y no suma XP;
 * solo el QR de ESA sesión registra la asistencia y la XP, una sola vez.
 */
const waitSync = (api, n = 1) => expect.poll(() => api.log.filter((r) => r.path === "/api/me/connections").length).toBeGreaterThanOrEqual(n);
const checkinPosts = (api) => api.log.filter((r) => r.path === "/api/me/checkins" && r.method === "POST").length;

test("check-in: el clic solo abre el escáner; QR de otra sesión, de conexión o ajeno no suman; el de la sesión suma una vez", async ({ page }) => {
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const api = await installMockApi(page);
  await fakeCamera(page);
  await seedSession(page);
  await page.goto("/#agenda");
  await waitSync(api);

  const items = page.locator("#agendaCard .agenda-item");
  const first = items.nth(0), code = await first.getAttribute("data-ses"), other = await items.nth(1).getAttribute("data-ses");
  const otherTitle = (await items.nth(1).locator(".font-semibold").first().textContent()).trim();
  const before = await engineState(page);
  const modal = page.locator("#m-qrscan"), msg = page.locator("#qsMsg");

  // 1) Clic en Check-in: se abre el escáner de la sesión, sin XP ni asistencia
  await first.locator('[data-act="attend"]').click();
  await expect(modal).toBeVisible();
  await expect(modal).toContainText("Escanea el QR de la sesión");
  let A = await engineState(page);
  expect(A.xp).toBe(before.xp);
  expect(A.attended).not.toContain(code);

  // 2) QR de otra sesión, QR de conexión y QR ajeno: mensaje claro y nada se suma
  await showQr(page, `knet:checkin:${other}`);
  await expect(msg).toContainText(`Este QR es de «${otherTitle}»`);
  await showQr(page, "knet1.Valentina Q.firma");
  await expect(msg).toContainText("QR de conexión de un asistente");
  await showQr(page, "https://example.com");
  await expect(msg).toContainText("no es de una sesión de KNET");
  await expect(modal).toBeVisible();
  A = await engineState(page);
  expect(A.xp).toBe(before.xp);
  expect(A.attended).toEqual(before.attended);
  expect(checkinPosts(api)).toBe(0);

  // 3) Cancelar: aviso y sin XP
  await modal.getByRole("button", { name: "Cancelar" }).click();
  await expect(modal).toBeHidden();
  await expect(page.locator("#toasts")).toContainText("Check-in cancelado");
  await showQr(page, null);
  A = await engineState(page);
  expect(A.xp).toBe(before.xp);
  expect(A.attended).not.toContain(code);

  // 4) El QR de esa sesión: asistencia + 40 XP, una sola vez, con method qr
  await showQr(page, `knet:checkin:${code}`);
  await first.locator('[data-act="attend"]').click();
  await expect(modal).toBeHidden();
  await expect(first).toHaveClass(/is-done/);
  await expect(first.locator(".chip-emerald")).toHaveText("Asististe · +40 XP");
  await expect.poll(() => api.checkins.has(code)).toBe(true);
  expect(api.lastCheckinMethod).toBe("qr");
  A = await engineState(page);
  expect(A.attended.filter((x) => x === code)).toHaveLength(1);
  await expect.poll(async () => (await engineState(page)).xp).toBe(before.xp + 40);
  await expect(first.locator('[data-act="attend"]')).toHaveCount(0); // no hay un segundo check-in
  expect(checkinPosts(api)).toBe(1);
  expect(errors).toEqual([]);
});

test("check-in: sin permiso de cámara se explica y no suma XP", async ({ page }) => {
  const api = await installMockApi(page);
  await page.addInitScript(() => { navigator.mediaDevices.getUserMedia = async () => { throw new DOMException("denied", "NotAllowedError"); }; });
  await seedSession(page);
  await page.goto("/#agenda");
  await waitSync(api);
  const before = await engineState(page);
  await page.locator('#agendaCard [data-act="attend"]').first().click();
  const modal = page.locator("#m-qrscan");
  await expect(modal).toContainText("Permiso de cámara denegado");
  await expect(modal).toContainText("No se sumó XP");
  await expect(modal.locator('[data-qs="ckcam"]')).toBeVisible(); // reintenta el check-in de la misma sesión
  const A = await engineState(page);
  expect(A.xp).toBe(before.xp);
  expect(A.attended).toEqual(before.attended);
});
