import { test, expect } from "@playwright/test";
import { installMockApi, seedSession, engineState } from "./support/mock-api.js";

/* «Agenda» y «Dossier» como componentes React (knet-frontend#54). El motor publica la vista y atiende las acciones,
   el selector de evento y día, y las casillas del plan por delegación en #appPanel. */
const waitSync = (api) => expect.poll(() => api.log.filter((r) => r.path === "/api/me/connections").length).toBeGreaterThanOrEqual(1);
const tab = (page, id) => page.locator(`#appPanel [data-react-tab="${id}"]`);

test("Agenda (React): días con foco, check-in y controles del resumen", async ({ page }) => {
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const api = await installMockApi(page);
  await seedSession(page);
  await page.goto("/#agenda");
  await waitSync(api);
  const t = tab(page, "agenda");
  await expect(t.locator("#agendaCard")).toBeVisible();
  await expect(page.locator("#engineTab")).toBeEmpty();
  await expect(t.locator(".evbar select[data-evsel=\"main\"]")).toBeVisible();
  const days = t.locator('[data-evday="main"]');
  if (await days.count() > 1) {
    await days.nth(1).click();
    await expect(days.nth(1)).toHaveAttribute("aria-selected", "true");
    await expect(days.nth(1)).toBeFocused();
    await expect(t.locator(".pcard-k").first()).toContainText("Día 2 de");
    await days.nth(0).click();
  }
  const first = t.locator(".agenda-item").first(), id = await first.getAttribute("data-ses");
  await first.locator('[data-act="attend"]').click();
  await expect(first).toHaveClass(/is-done/);
  await expect(first.locator(".chip-emerald")).toHaveText("Asististe · +40 XP");
  await expect(first.locator("[data-sumend]")).toBeVisible(); // controles del resumen (HTML del motor)
  await expect(t.locator(".pcard-h .chip-emerald")).toContainText("1/");
  expect((await engineState(page)).attended).toContain(id);
  expect(errors).toEqual([]);
});

test("Dossier (React): selector con «Todos», plan de 30 días, copiar sin portapapeles y generar", async ({ page }) => {
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.addInitScript(() => { // portapapeles bloqueado → el texto aparece en #copyFallback
    Object.defineProperty(navigator, "clipboard", { value: { writeText: () => Promise.reject(new Error("bloqueado")) }, configurable: true });
  });
  const api = await installMockApi(page);
  await seedSession(page);
  await page.goto("/#resumen");
  await waitSync(api);
  const t = tab(page, "resumen");
  await expect(t.locator(".pcard-t").first()).toHaveText("Dossier de Paola Prueba");
  await expect(page.locator("#engineTab")).toBeEmpty();
  await expect(t.locator('select[data-evsel="res"] option').first()).toHaveText(/^Todos mis eventos/);
  await expect(t.locator(".dcol")).toHaveCount(4);
  await expect(t.locator(".dcol").first().locator(".dempty")).toContainText("Aún no hay check-ins");

  // Plan de 30 días: la casilla la guarda el motor y el contador sube
  const box = t.locator(".dcheck input").first(), id = await box.getAttribute("data-action");
  await box.check();
  await expect(box).toBeChecked();
  await expect(t.locator(".stat").nth(3).locator(".stat-v")).toContainText("1/");
  expect((await engineState(page)).actions[id]).toBe(true);
  await box.uncheck();
  await expect(t.locator(".stat").nth(3).locator(".stat-v")).toContainText("0/");

  await t.locator('[data-act="copy"]').click();
  await expect(page.locator("#copyFallback")).toBeVisible();
  await expect(page.locator("#copyTa")).toBeFocused();
  await expect(page.locator("#copyTa")).toHaveValue(/DOSSIER POST-SUMMIT · Paola Prueba/);

  await t.locator('[data-act="gen"]').click(); // la IA del servidor responde 503: Dossier local
  await expect(t.locator(".pcard-h .chip-emerald")).toContainText("Generado ·");
  await expect(t.locator('[data-act="dospdf"]')).toBeVisible();
  expect(errors).toEqual([]);
});
