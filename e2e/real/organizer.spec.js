import { execFileSync } from "node:child_process";
import { existsSync } from "node:fs";
import path from "node:path";
import { test, expect } from "@playwright/test";
import { fakeCameraInPage, showQr } from "../support/camera.js";
import { signUpViaUi, goTab, dismissOverlays } from "../support/ui.js";
import { deleteTestAccount } from "../support/real-cleanup.js";

/**
 * Panel de creador de eventos contra knet-backend (knet-frontend#21 + knet-backend#18; solo admin desde knet-frontend#65):
 * una cuenta nueva recibe el rol admin (npm run user:role del backend: no hay endpoint para darse permisos), crea un
 * evento completo y lo publica; con rol de asistente (la cuenta admin no se inscribe) se inscribe, ve la agenda
 * oficial y hace check-in escaneando el QR firmado de la charla (knet-backend#44); de nuevo admin, borra el evento.
 * Backend: KNET_BACKEND_DIR (por defecto ./backend en CI o ../knet-backend en local), con DATABASE_URL de su .env.
 */
const API = process.env.E2E_API_URL || "http://localhost:4000";
const BACKEND = process.env.KNET_BACKEND_DIR || [path.resolve("backend"), path.resolve("..", "knet-backend")].find((d) => existsSync(path.join(d, "scripts", "set-role.js")));
const token = (page) => page.evaluate(() => JSON.parse(localStorage.getItem("knet-auth") || "null")?.accessToken);
const apiCall = async (page, method, p) => {
  const r = await fetch(API + p, { method, headers: { Authorization: `Bearer ${await token(page)}` } });
  return { status: r.status, json: r.status === 204 ? null : await r.json().catch(() => null) };
};
const engine = (page) => page.evaluate(() => JSON.parse(localStorage.getItem("knet-demo-v1") || "null"));

const setRole = (email, role) => execFileSync(process.execPath, ["scripts/set-role.js", email, role], { cwd: BACKEND, stdio: "pipe" });
const EV_NAME = "E2E Summit Real de Datos";

// Limpieza también si la prueba falla a medias: primero (como admin) el evento de prueba, que sin dueño pasaría por
// uno del catálogo, y después la cuenta
let created = null;
test.afterEach(async () => {
  const email = created; created = null;
  await deleteTestAccount(API, email, { beforeDelete: async (call) => {
    setRole(email, "admin");
    const mine = (await call("GET", "/api/admin/events")).json?.events || [];
    for (const e of mine.filter((x) => x.name === EV_NAME)) await call("DELETE", `/api/admin/events/${e.id}`);
  } });
});

test("admin real: crea y publica un evento, y como asistente lo usa", async ({ page }) => {
  test.skip(!BACKEND, "Sin knet-backend local para asignar el rol (KNET_BACKEND_DIR)");
  const problems = [];
  page.on("pageerror", (e) => problems.push(`pageerror: ${e.message}`));
  page.on("console", (m) => { if (m.type() === "error" && !/WebGL|GL Driver|GPU stall/.test(m.text())) problems.push(`console: ${m.text()}`); });

  await page.addInitScript(() => localStorage.setItem("knet-storage-pref", JSON.stringify({ preferencias: false })));
  await page.goto("/");
  const email = await signUpViaUi(page, { name: "E2E Organizadora" });
  created = email;
  await expect.poll(async () => (await engine(page))?.apiLinked).toBe(true);
  // Sin rol: /api/admin responde 403 y no hay panel
  expect((await apiCall(page, "GET", "/api/admin/events")).status).toBe(403);
  // Una cuenta organizer tampoco tiene panel (knet-frontend#65)
  setRole(email, "organizer");
  expect((await apiCall(page, "GET", "/api/admin/events")).status).toBe(403);
  setRole(email, "admin");

  await page.reload();
  await expect.poll(async () => (await engine(page))?.accountRole).toBe("admin");
  await goTab(page, "miseventos");
  await dismissOverlays(page, 500);
  await page.locator("#orgTab").click();
  const card = page.locator("#orgCard");
  await card.locator('[data-org="new"]').first().click();

  const f1 = card.locator('[data-org-form="details"]');
  await f1.locator('[name="name"]').fill(EV_NAME);
  await f1.locator('[name="city"]').selectOption("Cali");
  await f1.locator('[name="description"]').fill("Evento de prueba e2e contra el backend real de KNET.");
  await f1.locator('[name="tags"]').fill("Datos, IA");
  await f1.locator('[name="ind"][value="tech"]').check();
  await f1.locator('button[type="submit"]').click();
  await expect(card.locator(".org-step.is-cur")).toContainText("Días y agenda");

  await card.locator('[data-org="dayAdd"]').click();
  await card.locator('[name="day"]').fill("2027-09-15");
  await card.locator('[data-org-form="days"] button[type="submit"]').click();
  await expect(card.locator(".org-step.is-cur")).toContainText("Charlas");

  const fs = card.locator('[data-org-form="session"]');
  await fs.locator('[name="time"]').fill("09:30");
  await fs.locator('[name="title"]').fill("Keynote de apertura real");
  await fs.locator('[name="speaker"]').fill("Ana Pérez");
  await fs.locator('button[type="submit"]').click();
  await expect(card.locator(".org-msg")).toContainText("Charla agregada");

  await card.locator('[data-org="step"][data-v="4"]').first().click();
  const fm = card.locator('[data-org-form="mission"]');
  await fm.locator('[name="title"]').fill("Visita el stand de datos");
  await fm.locator('button[type="submit"]').click();
  await expect(card.locator(".org-msg")).toContainText("Misión agregada");

  await card.locator('[data-org="step"][data-v="5"]').first().click();
  await card.locator('[data-org="venue"][data-v="and"]').click();
  await expect(card.locator('[data-org="venue"][data-v="and"]')).toHaveAttribute("aria-checked", "true");

  await card.locator('[data-org="step"][data-v="6"]').first().click();
  await card.locator('[data-org="publish"]').click();
  await expect(card.locator(".org-msg")).toContainText("¡Publicado!");

  // Publicado en el catálogo del backend, con su agenda y su misión
  const mine = (await apiCall(page, "GET", "/api/admin/events")).json.events;
  const id = mine.find((e) => e.name === EV_NAME).id;
  const pub = await (await fetch(`${API}/api/events/${id}`)).json();
  expect(pub.event).toMatchObject({ hosted: true, status: "published", days: ["2027-09-15"] });
  expect(pub.event.sessions.map((s) => s.title)).toEqual(["Keynote de apertura real"]);
  expect(pub.event.missions.map((m) => m.title)).toEqual(["Visita el stand de datos"]);
  expect(pub.event.venue).toBeTruthy();

  // QR de check-in firmado y estático de cada charla (knet-backend#44); el catálogo no tiene QR oficial
  const codes = await apiCall(page, "GET", `/api/admin/events/${id}/checkin-codes`);
  expect(codes.status).toBe(200);
  const tok = codes.json.sessions.find((x) => x.sessionCode === `${id}:0:0`)?.token;
  expect(tok && tok.startsWith(`knetc1.${id}:0:0.`)).toBe(true);
  expect((await apiCall(page, "GET", `/api/admin/events/${id}/checkin-codes`)).json.sessions[0].token).toBe(tok); // estático: se puede imprimir
  const cat = await apiCall(page, "GET", "/api/admin/events/and/checkin-codes");
  expect([cat.status, cat.json?.error]).toEqual([409, "catalog_event"]);
  // La vista «QR de check-in» del panel (knet-frontend#107) pinta el QR de la charla con ese mismo token
  await card.locator('[data-org="back"]').first().click();
  await card.locator(`[data-org-ev="${id}"] [data-org="qr"]`).click();
  await expect(card.locator(".org-qr-item")).toHaveCount(1);
  await expect(card.locator(`.org-qr-item[data-qr-code="${id}:0:0"]`)).toContainText("Keynote de apertura real");
  await expect(card.locator(".org-qr-item svg[role=img] path")).toHaveCount(1);
  await card.locator('[data-org="vback"]').click();

  // Como asistente: inscripción, agenda oficial y check-in con el código del servidor
  setRole(email, "attendee");
  const mark = problems.length;
  await page.reload();
  await expect.poll(async () => (await engine(page))?.accountRole).toBe("attendee");
  // Al recargar, el navegador aún cree que es admin hasta el sync: el panel pide /api/admin, recibe 403 y se cierra
  // (onRoleLost). Ese 403 es el esperado al quitarle el rol; cualquier otro problema sigue contando.
  problems.splice(mark, problems.length - mark, ...problems.slice(mark).filter((p) => !/status of 403/.test(p)));
  await expect.poll(async () => ((await engine(page)).apiEvents || []).find((e) => e.id === id)?.sessions?.length).toBe(1);
  await goTab(page, "miseventos");
  await page.locator('[data-meview="explore"]').click();
  await page.locator(`#appPanel [data-act="evsave"][data-v="${id}"]`).first().click();
  await expect.poll(async () => ((await apiCall(page, "GET", "/api/me/registrations")).json?.registrations || []).map((r) => r.eventId)).toContain(id);
  await goTab(page, "agenda");
  await page.locator('#appPanel select[data-evsel="main"]').selectOption(id);
  const agenda = page.locator("#agendaCard");
  await expect(agenda).toContainText("Agenda oficial");
  const checkins = async () => ((await apiCall(page, "GET", `/api/me/checkins?eventId=${id}`)).json?.checkins || []).length;
  const modal = page.locator("#m-qrscan");
  await fakeCameraInPage(page);
  await agenda.locator(`[data-act="attend"][data-v="${id}:0:0"]`).click();
  // Sin firma (el código predecible) no vale: lo frena la app antes de llamar al servidor
  await showQr(page, `knet:checkin:${id}:0:0`);
  await expect(page.locator("#qsMsg")).toContainText("necesita el QR oficial firmado");
  // Firma falsa: la rechaza el servidor (400 invalid_checkin) y no se suma XP
  const mark2 = problems.length;
  await showQr(page, `knetc1.${id}:0:0.${"Z".repeat(43)}`);
  await expect(modal).toContainText("No se registró el check-in");
  await expect(modal).toContainText("Ese QR de check-in no es válido");
  problems.splice(mark2, problems.length - mark2, ...problems.slice(mark2).filter((p) => !/status of 400/.test(p))); // ese 400 es el esperado
  expect(await checkins()).toBe(0);
  // El QR firmado de la charla (el que imprime el admin): check-in con +40 XP del servidor
  await showQr(page, tok);
  await modal.locator('[data-qs="ckcam"]').click();
  await expect(modal).toBeHidden();
  await expect.poll(checkins).toBe(1);
  await expect(agenda.locator(`[data-ses="${id}:0:0"]`)).toHaveClass(/is-done/);

  expect(problems).toEqual([]);

  // Limpieza (de nuevo admin): el evento y la cuenta de prueba
  setRole(email, "admin");
  expect((await apiCall(page, "DELETE", `/api/admin/events/${id}`)).status).toBe(204);
  expect((await apiCall(page, "DELETE", "/api/me")).status).toBe(200);
});
