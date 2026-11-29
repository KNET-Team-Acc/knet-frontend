import { test, expect } from "@playwright/test";
import { installMockApi } from "./support/mock-api.js";

/* Las 4 experiencias clave de la landing (#caracteristicas), ya como componente React (knet-frontend#22) */

test("experiencias: pestañas con clic y teclado, y el chat de ejemplo del Concierge", async ({ page }) => {
  await installMockApi(page);
  await page.goto("/");
  const tabs = page.locator("#xpTabs .xp-tab"), stage = page.locator("#xpStage");
  await expect(tabs).toHaveCount(4);
  await expect(tabs.first()).toHaveAttribute("aria-selected", "true");
  await expect(stage).toContainText("Perfil listo en 2,1 s.");
  await expect(stage).toHaveAttribute("aria-labelledby", "xt-onb");

  await page.locator("#xt-gam").click();
  await expect(page.locator("#xt-gam")).toHaveAttribute("aria-selected", "true");
  await expect(stage.locator(".lp-lvl")).toHaveCount(5);
  await expect(stage.locator(".lp-lvl.cur")).toContainText("Tu nivel actual");
  await expect(stage.locator(".lp-lvl svg.lvl-badge")).toHaveCount(5);

  // Flechas: de Gamificación a AI Concierge, con el foco en la pestaña
  await page.locator("#xt-gam").focus();
  await page.keyboard.press("ArrowDown");
  await expect(page.locator("#xt-ai")).toHaveAttribute("aria-selected", "true");
  await expect(page.locator("#xt-ai")).toBeFocused();

  const pill = page.locator('#aiPills [data-q="1"]');
  await pill.click();
  await expect(pill).toBeDisabled();
  await expect(page.locator("#chatBox .bubble.me").last()).toHaveText("Resume el último keynote");
  await expect(page.locator("#chatBox .bubble.ai").last()).toContainText("Keynote en 3 ideas");

  await page.keyboard.press("ArrowUp"); // desde la pestaña con foco (AI) vuelve a Gamificación
  await page.locator("#xt-dos").click();
  await expect(stage).toContainText("Top aprendizajes");
  await page.locator("#xt-ai").click();
  await expect(page.locator("#chatBox .bubble")).toHaveCount(2); // el chat de ejemplo vuelve a empezar
});

test("experiencias: en inglés el traductor en vivo pasa los textos", async ({ page }) => {
  await installMockApi(page);
  await page.addInitScript(() => localStorage.setItem("knet-storage-pref", JSON.stringify({ preferencias: false })));
  await page.goto("/");
  await page.click("#langBtn");
  await page.click('#langMenu [data-lang="en"]');
  await expect(page.locator("#xt-onb .ttl")).toHaveText("Smart onboarding with LinkedIn MCP");
  await expect(page.locator("#xpStage")).toContainText("Profile ready in 2.1 s.");
  await page.locator("#xt-dos").click();
  await expect(page.locator("#xpStage")).toContainText("Top learnings");
});

test("experiencias: el scroll de la sección cambia de pestaña (universe.js hace clic en la .xp-tab)", async ({ page }) => {
  await installMockApi(page);
  await page.goto("/");
  const pin = page.locator("#chXp");
  const box = await pin.evaluate((el) => ({ top: el.getBoundingClientRect().top + window.scrollY, h: el.offsetHeight }));
  const len = box.h - (await page.evaluate(() => window.innerHeight));
  test.skip(len < 400, "la sección no está fijada en este tamaño de pantalla");
  await page.evaluate((y) => window.scrollTo(0, y), box.top + len * 0.6);
  await expect(page.locator("#xt-ai")).toHaveAttribute("aria-selected", "true");
  await expect(page.locator("#xpStage")).toContainText("Tengo 40 minutos libres");
});
