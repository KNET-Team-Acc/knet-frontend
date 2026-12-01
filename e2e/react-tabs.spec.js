import { test, expect } from "@playwright/test";
import { installMockApi, seedSession, engineState, peerConnection, peerKey, goOnline } from "./support/mock-api.js";

/**
 * Pestañas del panel que ya son componentes React (knet-frontend#22): «Mi perfil». El motor publica la vista
 * (src/state/engineStore.js) y sigue atendiendo las acciones por delegación en #appPanel.
 */
const waitSync = (api) => expect.poll(() => api.log.filter((r) => r.path === "/api/me/connections").length).toBeGreaterThanOrEqual(1);
const reactTab = (page) => page.locator('#appPanel [data-react-tab="perfil"]');

test("Mi perfil y Misiones las pinta React y el motor no toca esos nodos; las demás pestañas siguen en el motor", async ({ page }) => {
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => { if (m.type() === "error" && /react|flushSync|Warning/i.test(m.text())) errors.push(m.text()); });
  const api = await installMockApi(page);
  await seedSession(page);
  await page.goto("/#perfil");
  await waitSync(api);
  await expect(reactTab(page)).toBeVisible();
  await expect(page.locator("#engineTab")).toBeEmpty();
  await expect(reactTab(page).locator(".th-t")).toHaveText("Mi perfil");
  await expect(reactTab(page).locator(".kv")).toHaveCount(7);
  await page.evaluate(() => { location.hash = "#quests"; });
  await expect(page.locator('#appPanel [data-react-tab="quests"] .level-hero')).toBeVisible();
  await expect(page.locator("#engineTab")).toBeEmpty();
  await page.evaluate(() => { location.hash = "#miseventos"; }); // knet-frontend#54: ya no quedan pestañas del motor (salvo la cuenta admin)
  await expect(page.locator('#appPanel [data-react-tab="miseventos"] .me-seg')).toBeVisible();
  await expect(page.locator("#engineTab")).toBeEmpty();
  await page.evaluate(() => { location.hash = "#perfil"; });
  await expect(reactTab(page)).toBeVisible();
  expect(errors).toEqual([]);
});

test("Mi perfil (React): editar un dato da el foco al campo y Escape cancela", async ({ page }) => {
  const api = await installMockApi(page);
  await seedSession(page);
  await page.goto("/#perfil");
  await waitSync(api);
  await reactTab(page).locator('[data-act="pfedit"][data-v="company"]').click();
  await expect(page.locator("#pfe")).toBeFocused(); // el motor lo busca justo después de pintar (flushSync)
  await page.fill("#pfe", "Nubia Labs");
  await page.press("#pfe", "Escape");
  await expect(reactTab(page).locator(".kv-v").nth(2)).toHaveText("Acme");
  await reactTab(page).locator('[data-act="pfedit"][data-v="company"]').click();
  await page.fill("#pfe", "Nubia Labs");
  await page.locator('[data-act="pfsave"][data-v="company"]').click();
  await expect(reactTab(page).locator(".kv-v").nth(2)).toHaveText("Nubia Labs");
  await expect.poll(() => api.user.company).toBe("Nubia Labs");
});

test("Mi perfil (React): los interruptores de permisos cambian y ocultan los datos", async ({ page }) => {
  const api = await installMockApi(page);
  await seedSession(page);
  await page.goto("/#perfil");
  await waitSync(api);
  await expect(page.locator("#scope-profile")).toBeDisabled();
  await page.locator("#scope-industry").click();
  await expect(page.locator("#scope-industry")).not.toBeChecked();
  await expect(page.locator("#scope-industry")).toBeFocused(); // sin volver a montar el interruptor
  expect((await engineState(page)).scopes.industry).toBe(false);
  await expect(reactTab(page).locator(".kv-v").nth(3)).toHaveText("Oculto por ti");
  await page.locator("#scope-industry").click();
  await expect(page.locator("#scope-industry")).toBeChecked();
  expect((await engineState(page)).scopes.industry).toBe(true);
  // El registro de consentimiento se escribe justo después de pintar: aparece en el siguiente pintado (como antes)
  await expect(reactTab(page).locator(".auth-row").first()).toContainText("Industria y seniority: revocado");
});

test("Mi perfil (React): el selector de intereses del motor funciona dentro del componente", async ({ page }) => {
  const api = await installMockApi(page);
  await seedSession(page);
  await page.goto("/#perfil");
  await waitSync(api);
  await reactTab(page).locator('[data-act="pfedit"][data-v="interests"]').click();
  const picker = page.locator("#pfeInts");
  await expect(picker).toBeVisible();
  await picker.locator("[data-eint]").filter({ hasNotText: "Datos" }).first().click();
  await page.locator('[data-act="pfsave"][data-v="interests"]').click();
  await expect.poll(async () => (await engineState(page)).profile.interests.length).toBe(2);
  await expect(reactTab(page).locator(".kv-v").nth(5)).toHaveText(/^[^·]+ · [^·]+$/); // dos intereses, en el orden del catálogo
  await expect(reactTab(page).locator(".kv-v").nth(5)).toContainText("Datos");
});

test("Mi perfil (React) se traduce al inglés", async ({ page }) => {
  const api = await installMockApi(page);
  await seedSession(page);
  await page.goto("/#perfil");
  await waitSync(api);
  await page.click("#langBtn");
  await page.click('#langMenu [data-lang="en"]');
  await expect(reactTab(page).locator(".th-d")).toHaveText("Your personal data and privacy permissions.");
  await expect(reactTab(page).locator(".pcard-t").first()).toHaveText("My personal data");
  await expect(reactTab(page).locator(".pcard-t").nth(1)).toHaveText("MCP permissions");
  // Lo que React vuelve a pintar también se traduce
  await page.locator("#scope-interests").click();
  await expect(reactTab(page).locator(".kv-v").nth(5)).toHaveText("Hidden by you");
});

/* ---- Misiones (React) ---- */
const quests = (page) => page.locator('#appPanel [data-react-tab="quests"]');

test("Misiones (React): insignias que se voltean, sin «Simular toque NFC» y la misión del avatar abre el editor", async ({ page }) => {
  const api = await installMockApi(page);
  await seedSession(page);
  await page.goto("/#quests");
  await waitSync(api);
  await expect(quests(page).locator(".level-hero .ring-c")).toContainText("1");
  // El motor alterna «flipped» sobre el botón que pinta React; un repintado no se la quita
  const flip = quests(page).locator('[data-act="flip"]').first();
  await flip.click();
  await expect(flip).toHaveClass(/flipped/);
  await expect(quests(page).locator('[data-act="nfc"]')).toHaveCount(0);
  await expect(quests(page)).not.toContainText("Simular toque NFC");
  // Misiones verificables (knet-frontend#71): no hay «Completar»; «Ir» lleva a la acción y la misión se completa sola
  await expect(quests(page).locator('[data-act="complete"]')).toHaveCount(0);
  await expect(quests(page)).not.toContainText("Completar");
  await quests(page).locator('[data-act="mgo"][data-v="tech-m1"]').click(); // «Haz una pregunta en el deep dive de MCP»
  await expect(page.locator('#appPanel .agenda-item[data-ses="and:0:1"]')).toBeVisible();
  await expect(page.locator("#m-sesq")).toBeVisible();
  await page.locator("#sqText").fill("¿Cómo gobiernan los permisos de las herramientas MCP?");
  await page.locator("#m-sesq [data-sqsend]").click();
  await expect.poll(async () => (await engineState(page)).done).toContain("tech-m1");
  await expect.poll(() => api.missions.has("tech-m1")).toBe(true);
  expect(api.opOrder.indexOf("question:and:0:1")).toBeLessThan(api.opOrder.indexOf("mission:tech-m1")); // la acción llega antes que la misión
  await page.locator("#m-sesq [data-close]").first().click();
  await page.goto("/#quests");
  await expect(quests(page).locator('[data-act="mgo"][data-v="tech-m1"]')).toHaveCount(0);
  const flip2 = quests(page).locator('[data-act="flip"]').first();
  await flip2.click();
  await expect(flip2).toHaveClass(/flipped/);
  await goOnline(page, api); // un sync repinta la pestaña: no le quita «flipped»
  await expect.poll(() => api.log.filter((r) => r.path === "/api/me/connections").length).toBeGreaterThanOrEqual(2);
  await expect(flip2).toHaveClass(/flipped/);
  await quests(page).locator('.mission.special [data-act="avedit"]').click();
  await expect(page.locator("#m-avatar")).toBeVisible();
});

test("Misiones (React): invitar a una misión grupal, verla en curso y completarla", async ({ page }) => {
  await page.clock.install();
  const PEER = "Diego R.";
  const conn = peerConnection(7, PEER), key = peerKey(conn);
  const api = await installMockApi(page, { connections: [conn] });
  await seedSession(page, { extra: { connections: [PEER], xpSynced: [`conn:${PEER}`] } });
  await page.goto("/#quests");
  await waitSync(api);
  const card = quests(page).locator("#groupCard");
  const invite = card.locator('[data-gm="invite"]').first();
  await expect(invite).toBeVisible();
  const title = await invite.locator("xpath=ancestor::li[contains(@class,'gm2')]").locator(".gm2-title").innerText();
  await invite.click();
  const item = card.locator(".gm2").filter({ has: page.locator(".gm2-title", { hasText: title }) });
  const bar = item.locator('.gm-prog [role="progressbar"]');
  await expect(item).toContainText("Esperando a Diego…");
  await expect(bar).toHaveAttribute("aria-valuenow", "0");
  await page.clock.runFor(5200); // la otra persona acepta a los 5 s (simulado)
  await expect(item).toContainText("En curso con Diego");
  await expect(item.locator(".gm-prog")).toContainText("0 de 2 miembros completaron");
  const xp0 = (await engineState(page)).xp;
  // knet-frontend#70: marcar tu parte = 1 de 2 miembros (50 %), sin recargar; al confirmar Diego, 100 % y la XP
  await item.locator('[data-gm="done"]').click();
  await expect(item).toContainText("esperando a que Diego confirme");
  await expect(bar).toHaveAttribute("aria-valuenow", "50");
  await expect(item.locator(".gm-prog")).toContainText("1 de 2 miembros completaron");
  await expect(item.locator('[data-gm="done"]')).toHaveCount(0);
  expect((await engineState(page)).xp).toBe(xp0);
  await page.clock.runFor(5200);
  await expect(item).toContainText("Completada con Diego");
  await expect(bar).toHaveAttribute("aria-valuenow", "100");
  await expect(item.locator(".gm-prog")).toContainText("2 de 2 miembros completaron");
  await expect.poll(async () => (await engineState(page)).xp).toBeGreaterThan(xp0);
  expect(key.startsWith("u:")).toBe(true);
});

test("Misiones grupales: con una sola conexión sigue habiendo «Otra sugerencia» (primero la conexión, luego tus matches)", async ({ page }) => {
  const PEER = "Diego R.";
  // Matches del catálogo (GET /api/contacts) con los que aún no conectas
  const contact = (id, name) => ({ id, userId: null, name, initials: name.slice(0, 2).toUpperCase(), headline: "CTO · Fintech", industry: "tech", affinity: 80 + id,
    matchReason: "Comparte Datos contigo", interests: ["Datos"], likes: [], goal: "Escalar IA" });
  const api = await installMockApi(page, { connections: [peerConnection(7, PEER)], contacts: [contact(1, "Laura M."), contact(2, "Tomás G.")] });
  await seedSession(page, { extra: { connections: [PEER], xpSynced: [`conn:${PEER}`] } });
  await page.goto("/#quests");
  await waitSync(api);
  const item = quests(page).locator("#groupCard .gm2").first();
  // La primera sugerencia es tu conexión, con «Invitar» y la opción de ver otra
  await expect(item.locator(".gm-k")).toHaveText("Mejor conexión para esta misión");
  await expect(item.locator('[data-gm="invite"]')).toContainText("Invitar a Diego");
  const next = item.locator('[data-gm="next"]');
  await expect(next).toHaveText("Otra sugerencia");
  // La siguiente es un match con el que aún no conectas: se ofrece conectar, y se puede seguir pasando
  await next.click();
  await expect(item.locator(".gm-k")).toHaveText("Te sugerimos conectar con");
  await expect(item.locator('[data-gm="connect"]')).toBeVisible();
  await expect(item.locator(".gm-name")).not.toContainText("Diego");
  await expect(item.locator('[data-gm="next"]')).toBeVisible();
});
