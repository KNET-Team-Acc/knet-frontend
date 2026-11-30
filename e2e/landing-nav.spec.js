import { test, expect } from "@playwright/test";
import { installMockApi, seedSession } from "./support/mock-api.js";
import { dismissOverlays } from "./support/ui.js";

/* Landing (knet-frontend#63): sin «Cómo funciona KNET», 4 anclas en el header y enlaces del footer sin romper */

const ANCHORS = [["#ciclo", "El ciclo"], ["#experiencias", "Experiencias"], ["#simulador", "Simulador"], ["#privacidad", "Privacidad"]];

/** Espera a que el scroll suave termine con el ancla justo debajo de la barra fija */
async function expectBelowNav(page, sel) {
  await expect.poll(async () => page.evaluate((s) => {
    const nav = document.getElementById("nav").getBoundingClientRect().bottom, top = document.querySelector(s).getBoundingClientRect().top;
    return Math.abs(top - nav) <= 4;
  }, sel), { timeout: 8000 }).toBe(true);
}

test("la sección «Cómo funciona KNET» ya no está en la landing", async ({ page }) => {
  await installMockApi(page);
  await page.goto("/");
  await expect(page.locator("#problema")).toBeAttached();
  await expect(page.locator("#arquitectura, #arStage, #qrTok, .ar-flow, .ar-tech-box")).toHaveCount(0);
  for (const txt of ["Cómo funciona KNET", "Tres piezas, explicadas en simple.", "Ver el detalle técnico", "La inteligencia", "El recinto con QR"]) {
    await expect(page.locator("#top")).not.toContainText(txt);
  }
  await expect(page.locator('a[href="#arquitectura"], a[href="#demo"], a[href="#gamificacion"]')).toHaveCount(0);
});

test("header: 4 anclas centrales con buen offset, «Probar simulador» y «Conectar LinkedIn»", async ({ page }) => {
  await installMockApi(page);
  await page.goto("/");
  const links = page.locator("#nav .nav-landing a");
  await expect(links).toHaveCount(4);
  for (const [i, [href, txt]] of ANCHORS.entries()) {
    await expect(links.nth(i)).toHaveAttribute("href", href);
    await expect(links.nth(i)).toHaveText(txt);
    await expect(page.locator(href)).toBeAttached();
  }
  // Agrupan las secciones correctas
  await expect(page.locator("#ciclo #problema")).toBeAttached();
  await expect(page.locator("#ciclo #chCycle")).toBeAttached();
  await expect(page.locator("#experiencias #caracteristicas")).toBeAttached();
  await expect(page.locator("#simulador #demo")).toBeAttached();
  await expect(page.locator("#simulador #recinto3d")).toBeAttached();
  await expect(page.locator("#privacidad #confianza")).toBeAttached();
  // Equipo KNET no está en el header
  await expect(page.locator("#nav")).not.toContainText("Equipo");

  await expect(page.locator("#navTry")).toBeVisible();
  await expect(page.locator("#navTry")).toHaveAttribute("href", "#simulador");
  await expect(page.locator("#navConnect")).toBeVisible();
  await expect(page.locator("#navLblL")).toHaveText("Conectar LinkedIn");

  for (const [href] of ANCHORS) {
    await page.locator(`#nav .nav-landing a[href="${href}"]`).click();
    await expect(page).toHaveURL(new RegExp(`${href}$`));
    await expectBelowNav(page, href);
  }
  // La política de privacidad sigue abriéndose desde el footer (mismo hash, otro destino)
  await expect(page.locator("#m-legal")).toBeHidden();

  await page.locator("#nav .nav-landing a[href='#ciclo']").click();
  await expectBelowNav(page, "#ciclo");
  await page.locator("#navTry").click();
  await expectBelowNav(page, "#simulador");
  await expect(page.locator("#simEvents")).toBeInViewport();
});

test("header en inglés y menú móvil con las mismas anclas", async ({ page }) => {
  await installMockApi(page);
  await page.setViewportSize({ width: 390, height: 820 });
  await page.goto("/");
  await dismissOverlays(page, 400);
  await expect(page.locator("#nav .nav-landing")).toBeHidden();
  await expect(page.locator("#navTry")).toBeHidden();
  await page.click("#menuBtn");
  const mm = page.locator("#mobileMenu");
  await expect(mm).toBeVisible();
  await expect(mm.locator("a.navlink")).toHaveText(ANCHORS.map(([, t]) => t));
  await expect(mm.locator(".mm-try")).toHaveAttribute("href", "#simulador");
  await mm.locator("a[href='#experiencias']").click();
  await expect(mm).toBeHidden();
  await expectBelowNav(page, "#experiencias");

  await page.setViewportSize({ width: 1280, height: 860 });
  await page.click("#langBtn");
  await page.click('#langMenu [data-lang="en"]');
  await expect(page.locator("#nav .nav-landing a")).toHaveText(["The cycle", "Experiences", "Simulator", "Privacy"]);
  await expect(page.locator("#navTry")).toContainText("Try the simulator");
  await expect(page.locator("#navLblL")).toHaveText("Connect LinkedIn");
});

test("footer: los enlaces de producto llevan a secciones que existen y «Política de privacidad» abre el documento", async ({ page }) => {
  await installMockApi(page);
  await page.goto("/");
  const product = page.locator('footer nav[aria-label="Producto"] a[href^="#"]:not([data-open])');
  await expect(product).toHaveCount(3);
  for (const href of await product.evaluateAll((els) => els.map((a) => a.getAttribute("href")))) {
    await expect(page.locator(href)).toBeAttached();
  }
  // Otros enlaces de la landing hacia anclas: ninguno roto
  const broken = await page.evaluate(() => [...document.querySelectorAll('#nav a[href^="#"], main a[href^="#"], footer a[href^="#"]')]
    .filter((a) => !a.dataset.legal && a.dataset.open === undefined && a.dataset.registro === undefined && a.dataset.storagecfg === undefined)
    .map((a) => a.getAttribute("href")).filter((h) => h.length > 1 && !document.getElementById(h.slice(1)) && !["perfil"].includes(h.slice(1))));
  expect(broken).toEqual([]);

  await page.locator('footer nav[aria-label="Producto"] a[href="#simulador"]').click();
  await expectBelowNav(page, "#simulador");
  await dismissOverlays(page, 400);
  await page.locator('footer a[data-legal="privacidad"]').click();
  await expect(page.locator("#m-legal")).toBeVisible();
});

test("con sesión, el botón principal del header dice «Ir a mi panel» y abre el panel", async ({ page }) => {
  await installMockApi(page);
  await seedSession(page);
  await page.goto("/#perfil");
  await expect(page.locator("#appView")).toBeVisible();
  await dismissOverlays(page, 800);
  await expect(page.locator("#navConnect")).toBeHidden(); // dentro del panel no hace falta
  await page.locator('#nav a[href="#top"]').click();
  await expect(page.locator("#appView")).toBeHidden();
  await expect(page.locator("#navConnect")).toBeVisible();
  await expect(page.locator("#navLblL")).toHaveText("Ir a mi panel");
  // A 1280 px caben las 4 anclas y los dos botones (cerrar sesión y la insignia pasan a solo icono)
  await expect(page.locator("#nav .nav-landing a")).toHaveCount(4);
  await expect(page.locator("#nav .nav-landing")).toBeVisible();
  await expect(page.locator("#navTry")).toBeVisible();
  await expect(page.locator("#logoutBtn")).toBeVisible();
  await page.click("#navConnect");
  await expect(page.locator("#appView")).toBeVisible();
});
