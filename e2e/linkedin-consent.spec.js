/**
 * Pantalla «Permiso para conectar LinkedIn»: la casilla «Aceptar todo» (no premarcada) marca los datos opcionales,
 * la autorización de LinkedIn, los Términos y la Política; cada casilla se puede desmarcar y el consentimiento
 * registra que se usó «Aceptar todo».
 */
import { test, expect } from "@playwright/test";
import { installMockApi, LEGAL_VERSION } from "./support/mock-api.js";

const BOXES = ["#li-work", "#li-industry", "#li-skills", "#li-auth", "#li-tyc", "#li-priv"];
const localChain = (page) => page.evaluate(() => JSON.parse(localStorage.getItem("knet-consent-local") || "[]"));

async function openPermission(page, lang = "es") {
  await installMockApi(page);
  await page.addInitScript(({ legal, lang }) => {
    if (sessionStorage.getItem("e2e-seeded")) return;
    sessionStorage.setItem("e2e-seeded", "1");
    localStorage.setItem("knet-storage-pref", JSON.stringify({ preferencias: true, fecha: new Date().toISOString(), version: legal }));
    if (lang === "en") localStorage.setItem("knet-lang", "en");
  }, { legal: LEGAL_VERSION, lang });
  await page.goto("/");
  await page.locator("#navConnect").click(); // sin sesión: ventana de cuenta
  await page.locator("#m-auth [data-authlocal]").click(); // «Continuar sin cuenta» → «Crea tu perfil del Summit»
  await page.locator('#mcpChoice [data-mcp="auto"]').click();
  await expect(page.locator("#li-all")).toBeVisible();
}

test("LinkedIn: «Aceptar todo» marca y desmarca todo, queda indeterminada a medias y se registra en el consentimiento", async ({ page }) => {
  await openPermission(page);
  const all = page.locator("#li-all");
  await expect(all).not.toBeChecked(); // no viene premarcada (los datos opcionales sí: queda indeterminada)
  expect(await all.evaluate((el) => el.indeterminate)).toBe(true);
  await expect(page.locator("#li-auth")).not.toBeChecked();

  // Sin marcar nada, falta lo obligatorio
  await page.locator("[data-ligo]").click();
  await expect(page.locator("#liErr")).toBeVisible();

  await all.check();
  for (const id of BOXES) await expect(page.locator(id)).toBeChecked();
  await expect(page.locator("#liErr")).toBeHidden();
  await expect(page.locator("#li-basic")).toBeChecked(); // el obligatorio sigue marcado y bloqueado

  // Desmarcar una deja «Aceptar todo» indeterminada; volver a marcarla la deja completa
  await page.locator("#li-tyc").uncheck();
  await expect(all).not.toBeChecked();
  expect(await all.evaluate((el) => el.indeterminate)).toBe(true);
  await page.locator("#li-tyc").check();
  await expect(all).toBeChecked();
  expect(await all.evaluate((el) => el.indeterminate)).toBe(false);

  // Desmarcar «Aceptar todo» desmarca todo (salvo el obligatorio)
  await all.uncheck();
  for (const id of BOXES) await expect(page.locator(id)).not.toBeChecked();
  await expect(page.locator("#li-basic")).toBeChecked();

  await all.check();
  await page.locator("[data-ligo]").click();
  await expect.poll(async () => (await localChain(page)).some((r) => r.formulario === "Pantalla de permiso de LinkedIn MCP")).toBe(true);
  const rec = (await localChain(page)).find((r) => r.formulario === "Pantalla de permiso de LinkedIn MCP");
  expect(rec.metodo).toContain("Aceptar todo");
  expect(rec.autorizacion.campos).toEqual(["Nombre", "Cargo y empresa", "Industria y seniority", "Habilidades e intereses"]);
  expect(rec.documentos.map((d) => d.version)).toEqual([LEGAL_VERSION, LEGAL_VERSION]);
});

test("LinkedIn: aceptar casilla por casilla sigue funcionando y no menciona «Aceptar todo»", async ({ page }) => {
  await openPermission(page);
  for (const id of ["#li-auth", "#li-tyc", "#li-priv"]) await page.locator(id).check();
  await expect(page.locator("#li-all")).toBeChecked(); // todo quedó marcado a mano: la casilla lo refleja
  await page.locator("[data-ligo]").click();
  await expect.poll(async () => (await localChain(page)).some((r) => r.formulario === "Pantalla de permiso de LinkedIn MCP")).toBe(true);
  const rec = (await localChain(page)).find((r) => r.formulario === "Pantalla de permiso de LinkedIn MCP");
  expect(rec.metodo).not.toContain("Aceptar todo");
});

test("LinkedIn: «Aceptar todo» en inglés", async ({ page }) => {
  await openPermission(page, "en");
  await expect(page.locator('label[for="li-all"]')).toContainText("Accept all");
});
