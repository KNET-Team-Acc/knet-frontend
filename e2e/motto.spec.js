/**
 * Lema encima del footer (knet-frontend#78): entre 360 y 767 px es una cuadrícula 2×2 «Evento → Insight» /
 * «Conexión → Acción», sin cortes ni desbordes; desde 768 px, una sola fila.
 */
import { test, expect } from "@playwright/test";
import { installMockApi } from "./support/mock-api.js";

async function mottoLayout(page, width) {
  await page.setViewportSize({ width, height: 900 });
  await page.goto("/");
  const motto = page.locator(".motto").first();
  await motto.scrollIntoViewIfNeeded();
  return motto.evaluate((el) => {
    const row = el.querySelector(".motto-row");
    const vis = (c) => getComputedStyle(c).display !== "none";
    const nodes = [...row.querySelectorAll(".motto-node")].map((n) => { const r = n.getBoundingClientRect(); return { top: Math.round(r.top), left: r.left, right: r.right, w: Math.round(r.width), cut: n.scrollWidth > n.clientWidth }; });
    return {
      lines: [...new Set(nodes.map((n) => n.top))].length,
      inside: nodes.every((n) => n.left >= 0 && n.right <= innerWidth),
      cut: nodes.some((n) => n.cut),
      widths: [...new Set(nodes.map((n) => n.w))].length,
      arrows: [...row.querySelectorAll(".motto-arrow")].filter(vis).length,
      stars: [...row.querySelectorAll(".motto-star")].filter(vis).length,
      pageOverflow: document.documentElement.scrollWidth > innerWidth,
    };
  });
}

test.beforeEach(async ({ page }) => {
  await installMockApi(page);
  await page.addInitScript(() => localStorage.setItem("knet-storage-pref", JSON.stringify({ preferencias: false })));
});

for (const width of [360, 414, 600, 767]) {
  test(`lema a ${width} px: 2×2, píldoras del mismo ancho, sin cortes ni desbordes`, async ({ page }) => {
    const l = await mottoLayout(page, width);
    expect(l).toMatchObject({ lines: 2, inside: true, cut: false, widths: 1, arrows: 2, stars: 0, pageOverflow: false });
  });
}

test("lema a 768 px: una sola fila con sus tres flechas", async ({ page }) => {
  const l = await mottoLayout(page, 768);
  expect(l).toMatchObject({ lines: 1, inside: true, cut: false, arrows: 3, pageOverflow: false });
});
