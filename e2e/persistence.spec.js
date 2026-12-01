import { test, expect } from "@playwright/test";
import { installMockApi, seedSession, engineState } from "./support/mock-api.js";
import { checkinByScan } from "./support/camera.js";
import { goTab } from "./support/ui.js";

/* Persistencia del panel en el servidor (knet-frontend#22 · knet-backend#19): notificaciones, recompensas del
   avatar e historial del AI Concierge, más los enlaces del correo (recuperar contraseña y confirmar el correo). */

const waitSync = (api, n = 1) => expect.poll(() => api.log.filter((r) => r.path === "/api/me/connections").length).toBeGreaterThanOrEqual(n);
const loggedOut = (page) => page.addInitScript(() => localStorage.setItem("knet-storage-pref", JSON.stringify({ preferencias: false })));

test("notificaciones: llegan las de la cuenta, las nuevas se suben y abrir el panel las marca leídas en el servidor", async ({ page }) => {
  const api = await installMockApi(page, {
    notifications: [{ id: "srv1", type: "conn", title: "Diego R. aceptó tu solicitud", sub: "Desde otro dispositivo", data: {}, read: false, at: Date.now() - 60_000 }],
  });
  await seedSession(page, { extra: { notifs: [{ id: "old1", type: "event", title: "Te inscribiste en Andicom", sub: "Antes de la cuenta", at: Date.now() - 120_000, read: true }] } });
  await page.goto("/#quests");
  await waitSync(api);

  await expect.poll(async () => (await engineState(page)).notifs.find((n) => n.id === "srv1")?.sv).toBe(true);
  await expect(page.locator("#notifCount")).toHaveText("1");

  // Una notificación nueva (XP de un check-in) sube junto con la que estaba pendiente en este navegador
  await goTab(page, "agenda");
  await checkinByScan(page, page.locator('#appPanel [data-act="attend"]').first());
  await expect.poll(() => api.notifs.map((n) => n.id)).toContain("old1");
  await expect.poll(() => api.notifs.some((n) => n.type === "xp" && /XP/.test(n.title))).toBe(true);
  const old = api.notifs.find((n) => n.id === "old1");
  expect(old).toMatchObject({ type: "event", title: "Te inscribiste en Andicom", read: true });

  await page.locator("#notifBtn").click();
  await expect(page.locator("#notifPanel")).toContainText("Diego R. aceptó tu solicitud");
  await expect.poll(() => api.log.some((r) => r.path === "/api/me/notifications/read")).toBe(true);
  await expect.poll(() => api.notifs.every((n) => n.read)).toBe(true);

  await page.locator("#notifPanel [data-nclear]").click();
  await expect.poll(() => api.notifs.length).toBe(0);
});

test("recompensas: las reclamadas en la cuenta aparecen aquí y las nuevas se guardan en el servidor", async ({ page }) => {
  const api = await installMockApi(page, { user: { xp: 400 }, rewards: [{ kind: "item", id: "gorra" }] });
  await seedSession(page, { xp: 400, xpLocal: 0 });
  await page.goto("/#recompensas");
  await waitSync(api);
  await expect.poll(async () => (await engineState(page)).items).toContain("gorra");

  await page.locator('#appPanel [data-act="frameclaim"][data-v="neon"]').click();
  await expect.poll(() => api.rewards).toContainEqual({ kind: "frame", id: "neon" });
  expect((await engineState(page)).frames).toContain("neon");
});

test("Concierge: el historial guardado en la cuenta se ve en el chat", async ({ page }) => {
  const at = (s) => new Date(Date.now() - s * 1000).toISOString();
  const api = await installMockApi(page, { chat: [
    { id: 1, role: "user", content: "¿Dónde es el almuerzo?", sources: [], eventId: "and", at: at(90) },
    { id: 2, role: "assistant", content: "El almuerzo es en el <b>Hall</b> principal a las 12:30.", sources: [], eventId: "and", at: at(80) },
  ] });
  await seedSession(page);
  await page.goto("/#concierge");
  await waitSync(api);
  const log = page.locator("#chatLog");
  await expect(log).toContainText("¿Dónde es el almuerzo?");
  await expect(log).toContainText("El almuerzo es en el <b>Hall</b> principal"); // texto del servidor escapado, no HTML
  await expect(log.locator("b", { hasText: "Hall" })).toHaveCount(0);
  const chat = (await engineState(page)).chat;
  expect(chat.filter((m) => m.sid).map((m) => m.sid)).toEqual([1, 2]);
});

test("¿Olvidaste tu contraseña?: pide el enlace y el enlace #reset= deja elegir una nueva", async ({ page }) => {
  const api = await installMockApi(page, { email: true });
  await loggedOut(page);
  await page.goto("/");
  await page.locator("[data-connect]:visible").first().click();
  await page.locator("[data-authtab=login]").click();
  const forgot = page.locator("#authForgot");
  await expect(forgot).toHaveText("¿Olvidaste tu contraseña?");
  await forgot.click();
  await expect(page.locator("#authTitle")).toHaveText("Recupera tu contraseña");
  await expect(page.locator("#au-pass")).toBeHidden();
  await page.fill("#au-email", "olvide@knet.test");
  await page.click("#authSubmit");
  await expect(page.locator("#authNotice")).toContainText("te enviamos un enlace");
  expect(api.mail).toContainEqual({ kind: "forgot", value: "olvide@knet.test" });
  await forgot.click(); // «Volver a iniciar sesión»
  await expect(page.locator("#authTitle")).toHaveText("Entra a tu cuenta KNET");

  // Enlace del correo con un token que ya no sirve → aviso; con uno válido → contraseña nueva
  await page.goto("/#reset=reset-malo-xxxxxxxxxxxxxxxxxxxx");
  await expect(page.locator("#authTitle")).toHaveText("Elige una contraseña nueva");
  expect(new URL(page.url()).hash).toBe(""); // el token sale de la barra de direcciones
  await page.fill("#au-pass", "clave-nueva-2");
  await page.click("#authSubmit");
  await expect(page.locator("#authErr")).toContainText("El enlace no es válido");

  await page.goto("/#reset=reset-ok-xxxxxxxxxxxxxxxxxxxxxxx");
  await expect(page.locator("#au-email")).toBeHidden();
  await page.fill("#au-pass", "corta");
  await page.click("#authSubmit");
  await expect(page.locator("#authErr")).toContainText("al menos 8 caracteres");
  await page.fill("#au-pass", "clave-nueva-2");
  await page.click("#authSubmit");
  await expect(page.locator("#authNotice")).toContainText("cambiaste tu contraseña");
  await expect(page.locator("#authTitle")).toHaveText("Entra a tu cuenta KNET");
  expect(api.mail).toContainEqual({ kind: "reset", value: "clave-nueva-2" });
});

test("sin proveedor de correo no se ofrece recuperar la contraseña", async ({ page }) => {
  await installMockApi(page);
  await loggedOut(page);
  await page.goto("/");
  await page.locator("[data-connect]:visible").first().click();
  await page.locator("[data-authtab=login]").click();
  await expect(page.locator("#authLiRow")).toBeHidden();
  await expect(page.locator("#authForgot")).toBeHidden();
});

test("el enlace #verify= confirma el correo", async ({ page }) => {
  const api = await installMockApi(page, { email: true });
  await loggedOut(page);
  await page.goto("/#verify=verify-ok-xxxxxxxxxxxxxxxxxxxxxx");
  await expect(page.locator(".toast").filter({ hasText: "¡Confirmaste tu correo!" })).toBeVisible();
  expect(api.mail).toContainEqual({ kind: "verify", value: "verify-ok-xxxxxxxxxxxxxxxxxxxxxx" });
  expect(new URL(page.url()).hash).toBe("");
});
