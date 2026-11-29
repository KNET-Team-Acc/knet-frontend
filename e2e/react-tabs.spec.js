import { test, expect } from "@playwright/test";
import { installMockApi, seedSession, engineState, peerConnection, peerKey } from "./support/mock-api.js";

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

test("Misiones (React): insignias que se voltean, toque NFC con XP y la misión del avatar abre el editor", async ({ page }) => {
  const api = await installMockApi(page);
  await seedSession(page);
  await page.goto("/#quests");
  await waitSync(api);
  await expect(quests(page).locator(".level-hero .ring-c")).toContainText("1");
  // El motor alterna «flipped» sobre el botón que pinta React; un repintado no se la quita
  const flip = quests(page).locator('[data-act="flip"]').first();
  await flip.click();
  await expect(flip).toHaveClass(/flipped/);
  const xp0 = (await engineState(page)).xp;
  await quests(page).locator('[data-act="nfc"]').click();
  await expect.poll(async () => (await engineState(page)).xp).toBe(xp0 + 25);
  await expect(quests(page).locator(".lvl-id .tabular")).toContainText(`${xp0 + 25} XP`);
  await expect(flip).toHaveClass(/flipped/);
  // Completar una misión la quita de la lista y suma su XP
  const first = quests(page).locator('[data-act="complete"]').first(), code = await first.getAttribute("data-v");
  await first.click();
  await expect(quests(page).locator(`[data-act="complete"][data-v="${code}"]`)).toHaveCount(0);
  expect((await engineState(page)).done).toContain(code);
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
  await expect(item).toContainText("Esperando a Diego…");
  await page.clock.runFor(5200); // la otra persona acepta a los 5 s (simulado)
  await expect(item).toContainText("En curso con Diego");
  const xp0 = (await engineState(page)).xp;
  await item.locator('[data-gm="done"]').click();
  await expect(item).toContainText("Completada con Diego");
  await expect.poll(async () => (await engineState(page)).xp).toBeGreaterThan(xp0);
  expect(key.startsWith("u:")).toBe(true);
});
