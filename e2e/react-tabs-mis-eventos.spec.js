import { test, expect } from "@playwright/test";
import { installMockApi, seedSession } from "./support/mock-api.js";

/* «Mis eventos» como componente React (knet-frontend#54). «Mis inscripciones» e «Invitaciones» son JSX; el recinto 3D,
   «Explorar» y el panel de creador son islas del motor. */
const waitSync = (api) => expect.poll(() => api.log.filter((r) => r.path === "/api/me/connections").length).toBeGreaterThanOrEqual(1);

test("Mis eventos (React): resumen con detalle, evento activo, historial y cambio entre vistas", async ({ page }) => {
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const api = await installMockApi(page);
  await seedSession(page);
  await page.goto("/#miseventos");
  await waitSync(api);
  const t = page.locator('#appPanel [data-react-tab="miseventos"]');
  await expect(t.locator('.me-seg-b[data-meview="mine"]')).toHaveAttribute("aria-selected", "true");
  await expect(page.locator("#engineTab")).toBeEmpty();
  await expect(t.locator("#selEvCard .pcard-t")).toBeVisible();
  await expect(t.locator("#myEventsCard")).toHaveCount(0); // knet-frontend#65: sin «Eventos que creaste»
  await expect(t.locator(".ms-tile")).toHaveCount(3); // eventos activos, actividades presenciales, historial
  await expect(t.locator("#historyCard")).toBeVisible();

  // Tarjeta del resumen: abre su detalle con el foco en la tarjeta y se cierra
  const tile = t.locator('.ms-tile[data-mestat="evs"]');
  await expect(tile.locator("b")).toHaveText("1");
  await tile.click();
  await expect(tile).toHaveAttribute("aria-expanded", "true");
  await expect(tile).toBeFocused();
  await expect(t.locator("#meStatPanel .ms-row")).toHaveCount(1);
  await t.locator('#meStatPanel .ms-x').click();
  await expect(t.locator("#meStatPanel")).toHaveCount(0);

  // Islas del motor: el recinto y «Explorar»; y de vuelta a la vista en JSX
  await t.locator('.me-seg-b[data-meview="venue"]').click();
  await expect(t.locator('.me-seg-b[data-meview="venue"]')).toHaveAttribute("aria-selected", "true");
  await expect(t.locator("#selEvCard")).toHaveCount(0);
  await t.locator('.me-seg-b[data-meview="explore"]').click();
  await expect(t.locator('.me-seg-b[data-meview="explore"]')).toHaveAttribute("aria-selected", "true");
  // El asistente conserva el bloque de afinidad (solo se quitó en el catálogo del admin, knet-frontend#101)
  await expect(t).toContainText("Próximos eventos afines a tu perfil");
  await t.locator('.me-seg-b[data-meview="mine"]').click();
  await expect(t.locator("#selEvCard")).toBeVisible();
  expect(errors).toEqual([]);
});

test("Mis eventos (React): Invitaciones vacías no ofrecen proponer un evento (knet-frontend#66)", async ({ page }) => {
  const api = await installMockApi(page);
  await seedSession(page);
  await page.goto("/#miseventos");
  await waitSync(api);
  const t = page.locator('#appPanel [data-react-tab="miseventos"]');
  await t.locator("#invTab").click();
  await expect(t.locator("#invitesCard")).toBeVisible();
  await expect(t.locator("#invitesCard .ms-empty")).toHaveText("No tienes invitaciones pendientes. Aquí verás los cafés a los que te inviten.");
  await expect(t.locator("#invitesCard [data-ne=\"new\"]")).toHaveCount(0);
  await expect(t.locator("#invTab")).toHaveAttribute("aria-label", "Invitaciones · Sin pendientes");
});
