import { test, expect } from "@playwright/test";
import { installMockApi, seedSession, engineState, catalogConnection } from "./support/mock-api.js";

/* «Mi red» como componente React (knet-frontend#54). El grafo y la credencial QR siguen siendo islas del motor que React
   recrea en cada publicación; el resto (conexiones, matches, directorio) lo pinta React. */
const MATCH = "Laura M.", MK = "c:1";
const contact = () => ({ id: 1, userId: null, name: MATCH, initials: "LA", headline: "CTO · Fintech", industry: "tech", affinity: 88,
  matchReason: "Comparte Datos contigo", interests: ["Datos"], likes: [], goal: "Escalar IA" });
const waitSync = (api) => expect.poll(() => api.log.filter((r) => r.path === "/api/me/connections").length).toBeGreaterThanOrEqual(1);

test("Mi red (React): islas del motor vivas tras repintar y remover una conexión con confirmación", async ({ page }) => {
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const api = await installMockApi(page, { contacts: [contact()], connections: [catalogConnection(3, MATCH, "accepted", { contactId: 1 })] });
  await seedSession(page, { extra: { connections: [MATCH], xpSynced: [`conn:${MATCH}`] } });
  await page.goto("/#red");
  await waitSync(api);
  const t = page.locator('#appPanel [data-react-tab="red"]');
  await expect(t).toBeVisible();
  await expect(page.locator("#engineTab")).toBeEmpty();
  await expect(t.locator('.th-act[data-act^="qr"]')).toHaveText("Escanear credencial");
  await expect(t.locator("#qrCard #myQr svg")).toBeVisible();
  await expect(t.locator("#connsCard .cc")).toHaveCount(1);
  await expect(t.locator("#connsCard .pcard-t")).toHaveText("Mis conexiones (1)");

  // Remover: pide confirmación (el foco va a «Sí, remover»), se puede cancelar y luego confirmar
  await t.locator(`#connsCard [data-crm="${MK}"]`).click();
  await expect(t.locator("#connsCard .cc.ask .conn-q")).toHaveText("¿Remover a Laura?");
  await expect(t.locator(`#connsCard [data-cyes="${MK}"]`)).toBeFocused();
  await t.locator("#connsCard [data-cno]").click();
  await expect(t.locator("#connsCard .cc.ask")).toHaveCount(0);
  // Tras varios repintados, el grafo y la credencial siguen funcionando (el motor los vuelve a arrancar)
  await expect(t.locator("#netGraph")).toBeVisible();
  await expect.poll(() => t.locator("#netGraph").evaluate((c) => c.width)).toBeGreaterThan(0);
  await expect(t.locator("#qrCard #myQr svg")).toBeVisible();

  await t.locator(`#connsCard [data-crm="${MK}"]`).click();
  await t.locator(`#connsCard [data-cyes="${MK}"]`).click();
  await expect(t.locator("#connsCard .pcard-t")).toHaveText("Mis conexiones (0)");
  await expect(t.locator("#connsCard [data-cgo]")).toBeVisible();
  expect((await engineState(page)).connections).not.toContain(MK);
  expect(errors).toEqual([]);
});

test("Mi red (React): el atajo de un match abre su perfil y «Ver matches sugeridos» lleva a la sección", async ({ page }) => {
  const api = await installMockApi(page, { contacts: [contact()] });
  await seedSession(page);
  await page.goto("/#red");
  await waitSync(api);
  const t = page.locator('#appPanel [data-react-tab="red"]');
  await expect(t.locator(`#matchesCard .rm [data-avprof="${MK}"]`)).toBeVisible();
  await t.locator(`.red-chips [data-v="${MK}"]`).click();
  await expect(page.locator("#m-person")).toBeVisible();
  await expect(page.locator("#personName")).toHaveText(MATCH);
  await page.keyboard.press("Escape");
  await t.locator("#connsCard [data-cgo]").click();
  await expect(t.locator("#matchesCard")).toBeInViewport();
});
