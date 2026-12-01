import { test, expect } from "@playwright/test";
import { installMockApi, seedSession, engineState, goOnline, mockCheckinToken } from "./support/mock-api.js";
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
  // El check-in del keynote también cumple «Haz check-in en el keynote» (c7, +100; knet-frontend#71)
  await expect.poll(async () => (await engineState(page)).done).toContain("c7");
  await expect.poll(async () => (await engineState(page)).xp).toBe(before.xp + 40 + 100);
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

/* ---- Eventos del panel: QR firmado knetc1.<evento:día:slot>.<firma> (knet-backend#44) ---- */
const HEV = {
  id: "o000000069", name: "Foro de Check-in 2027", city: "Bogotá", description: "Evento del panel para probar el QR firmado.", status: "published",
  days: ["2027-06-10"], info: { tone: ["#1E1452", "#0E3A4A"], accent: "#BE82FF", lema: "Datos", para: "Equipos", formato: ["Presencial"], agenda: [], llevas: [] },
  tags: ["Datos"], industries: ["tech"], capacity: null, regs: [], surveys: [],
  sessions: [
    { id: 1, code: "o000000069:0:0", eventId: "o000000069", day: 0, slot: 0, time: "09:00", kind: "Keynote", title: "Apertura con datos", room: "Auditorio", speaker: "", tag: "Datos", tags: ["Datos"] },
    { id: 2, code: "o000000069:0:1", eventId: "o000000069", day: 0, slot: 1, time: "11:00", kind: "Panel", title: "Panel de gobierno de datos", room: "Sala Norte", speaker: "", tag: "Datos", tags: ["Datos"] },
  ],
};
const S0 = `${HEV.id}:0:0`, S1 = `${HEV.id}:0:1`;
const forged = (code) => `knetc1.${code}.${"Z".repeat(43)}`; // bien formado, firma falsa: solo el servidor lo detecta

async function openHosted(page) {
  const api = await installMockApi(page, { adminEvents: [HEV], registrations: [HEV.id] });
  await fakeCamera(page);
  await seedSession(page, { extra: { events: [HEV.id], sel: { main: { ev: HEV.id, day: 0 } } } });
  await page.goto("/#agenda");
  await waitSync(api);
  await expect.poll(async () => ((await engineState(page)).apiEvents || []).find((e) => e.id === HEV.id)?.sessions?.length).toBe(2);
  await expect(page.locator(`#agendaCard [data-ses="${S0}"]`)).toBeVisible();
  return api;
}

test("evento del panel: solo el QR firmado de la charla; sin firma, de otra charla u otro evento no suman; el servidor valida antes de sumar", async ({ page }) => {
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const api = await openHosted(page);
  const item = page.locator(`#agendaCard [data-ses="${S0}"]`), modal = page.locator("#m-qrscan"), msg = page.locator("#qsMsg");
  const before = await engineState(page);

  await item.locator('[data-act="attend"]').click();
  await expect(modal).toBeVisible();
  // Sin firma (el formato del catálogo) no vale en un evento del panel
  await showQr(page, `knet:checkin:${S0}`);
  await expect(msg).toContainText("necesita el QR oficial firmado");
  // QR firmado de otra charla del mismo evento y de otro evento
  await showQr(page, mockCheckinToken(S1));
  await expect(msg).toContainText("Este QR es de «Panel de gobierno de datos»");
  await showQr(page, mockCheckinToken("o000000099:0:0"));
  await expect(msg).toContainText("Ese QR es de otro evento");
  expect(api.log.filter((r) => r.path === "/api/me/checkins" && r.method === "POST")).toHaveLength(0);

  // Firma falsa: el servidor responde invalid_checkin y no se suma nada
  await showQr(page, forged(S0));
  await expect(modal).toContainText("No se registró el check-in");
  await expect(modal).toContainText("Ese QR de check-in no es válido");
  await expect(modal).toContainText("No se sumó XP");
  expect(api.checkinErrors).toEqual(["invalid_checkin"]);
  let A = await engineState(page);
  expect(A.xp).toBe(before.xp);
  expect(A.attended).not.toContain(S0);

  // El QR firmado correcto: «Intentarlo de nuevo» vuelve a abrir el escáner de la misma charla
  await showQr(page, mockCheckinToken(S0));
  await modal.locator('[data-qs="ckcam"]').click();
  await expect(modal).toBeHidden();
  await expect(item).toHaveClass(/is-done/);
  expect(api.checkins.has(S0)).toBe(true);
  expect(api.lastCheckinToken).toBe(mockCheckinToken(S0));
  A = await engineState(page);
  expect(A.attended.filter((x) => x === S0)).toHaveLength(1);
  expect(A.xpSynced).toContain(`checkin:${S0}`); // ya la cuenta el servidor: no queda XP local pendiente
  // y, como es el keynote, cumple «Haz check-in en el keynote» (c7, +100), que el servidor confirma después del check-in
  await expect.poll(() => api.missions.has("c7")).toBe(true);
  await expect.poll(async () => (await engineState(page)).xp).toBe(before.xp + 40 + 100);
  expect(errors).toEqual([]);
});

test("evento del panel sin conexión: se suma en local con el token; si al volver la red el servidor lo rechaza, se deshace", async ({ page }) => {
  const api = await openHosted(page);
  const item = page.locator(`#agendaCard [data-ses="${S0}"]`);
  const before = await engineState(page);

  api.offline = true;
  await showQr(page, forged(S0));
  await item.locator('[data-act="attend"]').click();
  await expect(page.locator("#m-qrscan")).toBeHidden();
  await expect(item).toHaveClass(/is-done/);
  // En local suma el check-in y la misión del keynote (c7), que queda en la cola detrás del check-in
  await expect.poll(async () => (await engineState(page)).done).toContain("c7");
  let A = await engineState(page);
  expect(A.xp).toBe(before.xp + 40 + 100);
  expect(A.outbox.find((o) => o.t === "checkin" && o.id === S0)).toMatchObject({ token: forged(S0) });
  expect(A.outbox.filter((o) => o.t === "checkin" || o.t === "mission").map((o) => o.t)).toEqual(["checkin", "mission"]);

  await goOnline(page, api);
  await expect.poll(() => api.checkinErrors).toEqual(["invalid_checkin"]);
  await expect.poll(async () => (await engineState(page)).attended).not.toContain(S0);
  // Sin check-in en el servidor, la misión tampoco se cumple (422): se deshacen las dos
  await expect.poll(async () => (await engineState(page)).done).not.toContain("c7");
  expect(api.missions.has("c7")).toBe(false);
  A = await engineState(page);
  expect(A.xp).toBe(before.xp);
  expect(A.outbox.filter((o) => o.t === "checkin")).toHaveLength(0);
  await expect(page.locator("#toasts")).toContainText("No se registró el check-in");
  await expect(item).not.toHaveClass(/is-done/);
});

test("evento del panel en inglés: los mensajes del QR firmado y del rechazo del servidor salen traducidos", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("knet-lang", "en"));
  const api = await openHosted(page);
  const modal = page.locator("#m-qrscan");
  await page.locator(`#agendaCard [data-ses="${S0}"] [data-act="attend"]`).click();
  await showQr(page, `knet:checkin:${S0}`);
  await expect(page.locator("#qsMsg")).toContainText("This talk needs its official signed QR");
  await showQr(page, mockCheckinToken("o000000099:0:0"));
  await expect(page.locator("#qsMsg")).toContainText("That QR belongs to another event");
  await showQr(page, forged(S0));
  await expect(modal).toContainText("Check-in wasn’t recorded");
  await expect(modal).toContainText("That check-in QR isn’t valid");
  expect(api.checkinErrors).toEqual(["invalid_checkin"]);
});
