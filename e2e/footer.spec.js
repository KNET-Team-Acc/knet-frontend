/**
 * Footer responsive (knet-frontend#75). Entre 360 y 639 px: marca centrada, Producto | Legal en dos
 * columnas y Contacto a todo el ancho (desde 410 px, sus enlaces alineados con esas columnas).
 * De 640 a 1023 px: Producto, Legal y Contacto en tres columnas bajo la marca. Sin desbordes,
 * enlaces sin cortar y con área táctil de al menos 32 px; la barra final centrada hasta 760 px.
 */
import { test, expect } from "@playwright/test";
import { installMockApi } from "./support/mock-api.js";

async function footerLayout(page, width) {
  await page.setViewportSize({ width, height: 900 });
  await page.goto("/");
  const grid = page.locator(".ft-grid");
  await grid.scrollIntoViewIfNeeded();
  return grid.evaluate((g) => {
    const box = (el) => el.getBoundingClientRect();
    const [brand, product, legal, contact] = [...g.children];
    const links = [...g.querySelectorAll(".ft-col > a, .ft-legal summary")].filter((a) => !a.closest("[hidden]"));
    const linkBoxes = links.map(box);
    const contactLinks = [...contact.querySelectorAll(":scope > a")].map(box);
    const bar = document.querySelector("footer .footbar");
    const barKids = [...bar.children].map(box);
    const gridBox = box(g);
    return {
      cols: getComputedStyle(g).gridTemplateColumns.split(" ").length,
      brandCentered: getComputedStyle(brand).textAlign === "center",
      brandFull: Math.abs(box(brand).width - gridBox.width) < 1,
      productLegalSameRow: Math.abs(box(product).top - box(legal).top) < 1,
      contactFull: Math.abs(box(contact).width - gridBox.width) < 1,
      contactSameRow: Math.abs(box(contact).top - box(product).top) < 1,
      // Desde 410 px, «Configurar almacenamiento» empieza donde empieza la columna Legal
      contactAligned: contactLinks.length === 2 && Math.abs(contactLinks[1].left - box(legal).left) < 1 && Math.abs(contactLinks[0].top - contactLinks[1].top) < 1,
      inside: linkBoxes.every((r) => r.left >= 0 && r.right <= innerWidth + 0.5),
      cut: links.some((a) => a.scrollWidth > a.clientWidth + 1),
      minTap: Math.round(Math.min(...linkBoxes.map((r) => r.height))),
      barStacked: barKids.length === 2 && barKids[1].top > barKids[0].top,
      barCentered: barKids.every((r) => Math.abs((r.left + r.right) / 2 - innerWidth / 2) < 2),
      pageOverflow: document.documentElement.scrollWidth > innerWidth,
    };
  });
}

test.beforeEach(async ({ page }) => {
  await installMockApi(page);
  await page.addInitScript(() => localStorage.setItem("knet-storage-pref", JSON.stringify({ preferencias: false })));
});

for (const width of [360, 390]) {
  test(`footer a ${width} px: dos columnas, Contacto apilado a todo el ancho, sin desbordes`, async ({ page }) => {
    const l = await footerLayout(page, width);
    expect(l).toMatchObject({ cols: 2, brandCentered: true, brandFull: true, productLegalSameRow: true, contactFull: true, contactAligned: false, inside: true, cut: false, barStacked: true, barCentered: true, pageOverflow: false });
    expect(l.minTap).toBeGreaterThanOrEqual(32);
  });
}

for (const width of [414, 600]) {
  test(`footer a ${width} px: dos columnas y los enlaces de Contacto alineados con ellas`, async ({ page }) => {
    const l = await footerLayout(page, width);
    expect(l).toMatchObject({ cols: 2, brandCentered: true, productLegalSameRow: true, contactFull: true, contactAligned: true, inside: true, cut: false, barStacked: true, barCentered: true, pageOverflow: false });
    expect(l.minTap).toBeGreaterThanOrEqual(32);
  });
}

for (const width of [640, 720, 760]) {
  test(`footer a ${width} px: Producto, Legal y Contacto en tres columnas, barra centrada`, async ({ page }) => {
    const l = await footerLayout(page, width);
    expect(l).toMatchObject({ cols: 3, brandCentered: true, brandFull: true, productLegalSameRow: true, contactSameRow: true, inside: true, cut: false, barStacked: true, barCentered: true, pageOverflow: false });
    expect(l.minTap).toBeGreaterThanOrEqual(32);
  });
}

test("footer a 768 px (tablet): tres columnas y la barra final en una fila", async ({ page }) => {
  const l = await footerLayout(page, 768);
  expect(l).toMatchObject({ cols: 3, brandFull: true, contactSameRow: true, inside: true, cut: false, barStacked: false, pageOverflow: false });
});

test("footer en escritorio (1280 px): sin cambios, cuatro columnas", async ({ page }) => {
  const l = await footerLayout(page, 1280);
  expect(l).toMatchObject({ cols: 4, contactSameRow: true, inside: true, pageOverflow: false });
});
