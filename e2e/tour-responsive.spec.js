import { test, expect } from "@playwright/test";
import { installMockApi, seedSession, engineState } from "./support/mock-api.js";

/**
 * Tour guiado en responsive (knet-frontend#76): entre 360 y 768 px (y en horizontal bajo) la tarjeta no tapa la zona
 * resaltada, queda entera en pantalla y se cierra con la X. En escritorio sigue al lado de la pestaña resaltada.
 */
const waitSync = (api) => expect.poll(() => api.log.filter((r) => r.path === "/api/me/connections").length).toBeGreaterThanOrEqual(1);

const geometry = (page) => page.evaluate(() => {
  const box = (s) => { const e = document.querySelector(s); if (!e) return null; const b = e.getBoundingClientRect(); return { top: b.top, bottom: b.bottom, left: b.left, right: b.right }; };
  const spot = document.querySelector(".tour-spot"), actions = document.querySelector(".tour-card .tour-actions");
  return {
    vw: window.innerWidth, vh: window.innerHeight, card: box(".tour-card"), spot: box(".tour-spot"), x: box(".tour-card .tour-x"),
    spotOn: !!spot && spot.style.opacity === "1", step: document.querySelector(".tour-k")?.textContent || "",
    actionsFit: !!actions && actions.scrollWidth <= actions.clientWidth + 1,
  };
});
const overlap = (a, b) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;

async function openTour(page, { width, height }) {
  await page.setViewportSize({ width, height });
  const api = await installMockApi(page);
  await seedSession(page);
  await page.goto("/#perfil");
  await waitSync(api);
  await page.locator("[data-tour-open]:visible").click(); // < 1024 px: #tourBtnM (en el panel); escritorio: #tourBtn
  await expect(page.locator(".tour")).toHaveCount(1);
}

for (const vp of [{ width: 360, height: 640 }, { width: 390, height: 844 }, { width: 768, height: 1024 }, { width: 640, height: 360 }]) {
  test(`tour responsive ${vp.width}×${vp.height}: la tarjeta no tapa la zona resaltada y se cierra con la X`, async ({ page }) => {
    await openTour(page, vp);
    await page.locator('.tour [data-tour="next"]').click(); // intro → paso 1
    for (let i = 1; i <= 8; i++) {
      await expect(page.locator(".tour-k")).toContainText(`Paso ${i} de 8`);
      await expect.poll(async () => (await geometry(page)).spotOn, { message: `resaltado visible en el paso ${i}` }).toBe(true);
      await page.waitForTimeout(450); // transiciones de la tarjeta y del resaltado
      const g = await geometry(page);
      expect(overlap(g.card, g.spot), `paso ${i}: la tarjeta tapa la zona resaltada ${JSON.stringify(g)}`).toBe(false);
      expect(g.card.top, `paso ${i}: tarjeta dentro de la pantalla`).toBeGreaterThanOrEqual(0);
      expect(g.card.bottom).toBeLessThanOrEqual(g.vh);
      expect(g.card.left).toBeGreaterThanOrEqual(0);
      expect(g.card.right).toBeLessThanOrEqual(g.vw);
      expect(g.x.top).toBeGreaterThanOrEqual(0); // la X de cerrar siempre a la vista
      expect(g.actionsFit, `paso ${i}: los botones caben sin desbordar`).toBe(true);
      if (i < 8) await page.locator('.tour [data-tour="next"]').click();
    }
    await page.locator(".tour .tour-x").click();
    await expect(page.locator(".tour")).toHaveCount(0);
    expect((await engineState(page)).tourSeen).toBe(true);
  });
}

test("tour en escritorio: la tarjeta sigue al lado de la pestaña resaltada", async ({ page }) => {
  await openTour(page, { width: 1280, height: 860 });
  await page.locator('.tour [data-tour="next"]').click();
  await expect(page.locator(".tour-k")).toContainText("Paso 1 de 8");
  await page.waitForTimeout(500);
  const g = await geometry(page);
  expect(g.spotOn).toBe(true);
  expect(g.card.left).toBeGreaterThan(g.spot.right); // a la derecha del menú lateral, como antes
  expect(overlap(g.card, g.spot)).toBe(false);
  await page.keyboard.press("Escape");
  await expect(page.locator(".tour")).toHaveCount(0);
});
