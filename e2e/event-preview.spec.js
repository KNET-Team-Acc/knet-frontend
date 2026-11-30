import { test, expect } from "@playwright/test";
import { installMockApi } from "./support/mock-api.js";

/** Textos de versiones anteriores del simulador (charlas, salas y cargos inventados) que no deben volver */
const INVENTED = ["Sala Quantum", "Sala Nexus", "Sala Orbit", "Auditorio Principal", "Lab 1", "Lab 3", "Engineering Manager", "Head de Riesgo Digital", "148 sesiones", "Agentes autónomos en producción"];

/** Porcentajes de afinidad de las tarjetas, en orden */
const percents = async (page) => (await page.locator("#simEvents [data-sim-pct]").allTextContents()).map((x) => parseInt(x, 10));
/** Ids de los eventos, en orden */
const order = (page) => page.locator("#simEvents [data-sim-ev]").evaluateAll((els) => els.map((e) => e.dataset.simEv));

test("vista previa de tu evento: eventos reales con afinidad distinta por evento según los intereses (knet-frontend#63)", async ({ page }) => {
  await installMockApi(page);
  await page.goto("/");
  const demo = page.locator("#demo"), app = page.locator("#app");
  await expect(demo.locator(".eyebrow")).toHaveText("Vista previa de tu evento");
  await demo.scrollIntoViewIfNeeded();

  // Tecnología (por defecto) con sus 3 intereses marcados
  await expect(page.locator("#indGrid [data-ind='tech']")).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator("#simInts [aria-pressed='true']")).toHaveCount(3);
  await expect(page.locator("#simIntsCount")).toHaveText("3 de 5");
  const cards = page.locator("#simEvents [data-sim-ev]");
  await expect(cards.first()).toBeVisible();
  const n = await cards.count();
  expect(n).toBeGreaterThanOrEqual(4);

  // Porcentajes enteros, distintos entre sí y de mayor a menor
  const p0 = await percents(page);
  expect(p0).toHaveLength(n);
  expect(new Set(p0).size).toBe(n);
  expect(p0).toEqual([...p0].sort((a, b) => b - a));
  await expect(cards.first()).toContainText("Mejor opción");
  await expect(page.locator("#evName")).toHaveText("Edutechnia 2027");
  await expect(page.locator("#evSrc")).toHaveAttribute("href", "https://www.edutechnia.com/");
  await expect(page.locator("#view-evento")).toContainText("Corferias · Bogotá");
  await expect(cards.first().locator(".sim-ev-tag")).toContainText(["Agentes de IA"]);

  // Sumar intereses de energía cambia los porcentajes y el orden: Andina Link pasa a ser la mejor opción
  const before = await order(page);
  await page.locator("#simInts [data-int='Transición energética']").click();
  await page.locator("#simInts [data-int='Gemelos digitales']").click();
  await expect(page.locator("#simIntsCount")).toHaveText("5 de 5");
  await expect(page.locator("#evName")).toHaveText("Andina Link Smart Cities Expo 2027");
  const p1 = await percents(page);
  expect(new Set(p1).size).toBe(p1.length);
  expect(p1).not.toEqual(p0);
  expect(await order(page)).not.toEqual(before);
  await expect(cards.first().locator(".sim-ev-tag")).toHaveText(["Transición energética", "Gemelos digitales"]);

  // Máximo 5 intereses: el resto queda deshabilitado hasta quitar uno
  await expect(page.locator("#simInts [aria-pressed='false']").first()).toBeDisabled();
  await page.locator("#simInts [data-int='MCP']").click();
  await expect(page.locator("#simIntsCount")).toHaveText("4 de 5");
  await expect(page.locator("#simInts [aria-pressed='false']").first()).toBeEnabled();

  // Quitar todos los intereses: siguen siendo distintos (los desempata industria, objetivo y fechas)
  for (const x of await page.locator("#simInts [aria-pressed='true']").evaluateAll((els) => els.map((e) => e.dataset.int))) {
    await page.locator(`#simInts [data-int='${x}']`).click();
  }
  await expect(page.locator("#simIntsCount")).toHaveText("0 de 5");
  const p2 = await percents(page);
  expect(new Set(p2).size).toBe(p2.length);
  await expect(cards.first().locator(".sim-ev-none")).toHaveText("Sin intereses en común");

  // Cambiar de industria restablece sus intereses; banca → AI Summit
  await page.locator("#indGrid [data-ind='banca']").click();
  await expect(page.locator("#simInts [aria-pressed='true']")).toHaveCount(3);
  await expect(page.locator("#evName")).toHaveText("AI Summit Colombia 2027");
  await expect(page.locator("#evSub")).toContainText("fecha por confirmar");

  // Elegir otra tarjeta abre su detalle
  await page.locator("#simEvents [data-sim-ev='and']").click();
  await expect(page.locator("#simEvents [data-sim-ev='and']")).toHaveAttribute("aria-pressed", "true");
  await expect(page.locator("#evName")).toHaveText("Andina Link Smart Cities Expo 2027");
  await page.locator("#simEvents [data-sim-ev='ais']").click();
  await expect(page.locator("#evName")).toHaveText("AI Summit Colombia 2027");

  // Formato: bloques publicados en la ficha + aviso de que la agenda la publica el organizador
  await page.click("#t-formato");
  await expect(page.locator("#view-formato")).toBeVisible();
  await expect(page.locator("#view-formato")).toContainText("Por confirmar");
  await expect(page.locator("#view-formato [data-sim-note]")).toContainText("KNET no los inventa");

  // Concierge: responde con datos del catálogo
  await page.click("#t-concierge");
  await page.locator('#view-concierge [data-sq="0"]').click();
  await expect(page.locator("#simChat .bubble.ai").last()).toContainText("Sede por confirmar · Bogotá");
  await page.locator('#view-concierge [data-sq="2"]').click();
  await expect(page.locator("#simChat .bubble.ai").last()).toContainText("ANDICOM 2027");

  // Misiones de ejemplo: suman XP
  await page.click("#t-misiones");
  await page.locator("#view-misiones button[data-xp]").first().click();
  await expect(page.locator("#xpLabel")).toHaveText("100 XP");
  await expect(page.locator("#view-misiones .mission.done")).toHaveCount(1);

  for (const txt of INVENTED) await expect(app).not.toContainText(txt);
});

test("vista previa de tu evento: textos e intereses en inglés al cambiar de idioma", async ({ page }) => {
  await installMockApi(page);
  await page.addInitScript(() => localStorage.setItem("knet-storage-pref", JSON.stringify({ preferencias: false })));
  await page.goto("/");
  await expect(page.locator("#evName")).toHaveText("Edutechnia 2027");

  await page.click("#langBtn");
  await page.click('#langMenu [data-lang="en"]');
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
  await expect(page.locator("#demo .eyebrow")).toHaveText("Your event preview");
  await expect(page.locator("#demo h2")).toHaveText("Pick your interests and see which real events fit you.");
  await expect(page.locator("#simIntsCount")).toHaveText("3 of 5");
  await expect(page.locator("#simInts [data-int='Agentes de IA']")).toHaveText("AI agents");
  await expect(page.locator("#simEvents [data-sim-ev]").first()).toContainText("Best fit");
  await expect(page.locator("#t-evento")).toHaveText("The event");
  await page.click("#t-concierge");
  await expect(page.locator('#view-concierge [data-sq="0"]')).toHaveText("When and where is it?");
  await page.click("#t-formato");
  await expect(page.locator("#view-formato [data-sim-note]")).toContainText("KNET doesn’t make them up");

  await page.locator("#indGrid [data-ind='energia']").click();
  await expect(page.locator("#evName")).toHaveText("Andina Link Smart Cities Expo 2027");

  await page.click("#langBtn");
  await page.click('#langMenu [data-lang="es"]');
  await expect(page.locator("html")).toHaveAttribute("lang", "es");
  await expect(page.locator("#demo .eyebrow")).toHaveText("Vista previa de tu evento");
  await expect(page.locator("#t-evento")).toHaveText("El evento");
  await expect(page.locator("#simInts [data-int='Transición energética']")).toHaveText("Transición energética");
});
