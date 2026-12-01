import { test, expect } from "@playwright/test";
import { installMockApi, seedSession } from "./support/mock-api.js";

/**
 * Botón «Tour guiado por KNET» en móvil (regresión): por debajo de 1024 px estaba dentro del menú pegajoso
 * (.app-side, sticky) con fondo translúcido y se montaba sobre el encabezado de cada pestaña (insignia .th-n
 * «01», «02»… y título). Ahora va en el flujo del panel (#tourBtnM), antes del encabezado y con fondo opaco;
 * en escritorio sigue en el menú lateral (#tourBtn). SHOTS_DIR = carpeta para guardar las capturas.
 */
const waitSync = (api) => expect.poll(() => api.log.filter((r) => r.path === "/api/me/connections").length).toBeGreaterThanOrEqual(1);
const TABS = ["perfil", "quests", "recompensas", "concierge", "agenda", "resumen", "red", "miseventos"];

const geometry = (page) => page.evaluate(() => {
  const box = (e) => { if (!e) return null; const b = e.getBoundingClientRect(); return { top: b.top, bottom: b.bottom, left: b.left, right: b.right, w: b.width, h: b.height }; };
  const btn = document.querySelector("#tourBtnM"), badge = document.querySelector("#appPanel .th .th-n");
  const nb = box(badge), hit = nb ? document.elementFromPoint((nb.left + nb.right) / 2, (nb.top + nb.bottom) / 2) : null;
  const bg = btn ? getComputedStyle(btn).backgroundColor : "";
  const alpha = /rgba\([^)]*,\s*([\d.]+)\)/.exec(bg)?.[1];
  return {
    btn: box(btn), th: box(document.querySelector("#appPanel .th")), badge: nb, title: box(document.querySelector("#appPanel .th .th-t")),
    badgeFree: !!badge && !!hit && (hit === badge || badge.contains(hit)),
    inSide: !!btn?.closest(".app-side"), position: btn ? getComputedStyle(btn).position : "", opaque: alpha === undefined ? bg !== "" && bg !== "transparent" : Number(alpha) === 1, bg,
  };
});
const overlap = (a, b) => !!a && !!b && a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;

for (const vp of [{ width: 390, height: 844 }, { width: 360, height: 640 }]) {
  test(`móvil ${vp.width}×${vp.height}: «Tour guiado por KNET» va antes del encabezado, opaco y sin tapar la insignia en todas las pestañas`, async ({ page }, testInfo) => {
    await page.setViewportSize(vp);
    const api = await installMockApi(page);
    await seedSession(page);
    await page.goto("/#perfil");
    await waitSync(api);
    for (const tab of TABS) {
      await page.goto(`/#${tab}`);
      await expect(page.locator("#appPanel .th .th-n")).toBeVisible();
      await page.evaluate(() => window.scrollTo(0, 0));
      await page.waitForTimeout(150);
      const shot = await page.screenshot();
      await testInfo.attach(`${vp.width}-${tab}`, { body: shot, contentType: "image/png" });
      if (process.env.SHOTS_DIR) await page.screenshot({ path: `${process.env.SHOTS_DIR}/${vp.width}-${tab}.png` });

      await expect(page.locator("#tourBtnM"), `${tab}: botón del tour visible en el panel`).toBeVisible();
      await expect(page.locator("#tourBtn")).toBeHidden();
      const g = await geometry(page);
      expect(g.inSide, `${tab}: fuera del menú pegajoso`).toBe(false);
      expect(g.position, `${tab}: en el flujo normal`).toBe("static");
      expect(g.opaque, `${tab}: fondo opaco (${g.bg})`).toBe(true);
      expect(g.btn.bottom, `${tab}: antes del encabezado`).toBeLessThanOrEqual(g.th.top + 0.5);
      expect(overlap(g.btn, g.badge), `${tab}: no tapa la insignia`).toBe(false);
      expect(overlap(g.btn, g.title), `${tab}: no tapa el título`).toBe(false);
      expect(g.badgeFree, `${tab}: nada encima de la insignia`).toBe(true);

      // Se desplaza con el contenido: no queda pegado encima del panel
      await page.evaluate(() => window.scrollBy(0, 400));
      await page.waitForTimeout(100);
      const g2 = await geometry(page);
      const scrolled = await page.evaluate(() => window.scrollY);
      if (scrolled > 50) expect(g2.btn.top, `${tab}: se mueve con la página`).toBeLessThan(g.btn.top - 40);
    }
    await page.goto("/#perfil");
    await page.locator("#tourBtnM").click();
    await expect(page.locator(".tour")).toHaveCount(1);
  });
}

test("escritorio: el botón del tour sigue en el menú lateral", async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 860 });
  const api = await installMockApi(page);
  await seedSession(page);
  await page.goto("/#recompensas");
  await waitSync(api);
  await expect(page.locator(".app-side #tourBtn")).toBeVisible();
  await expect(page.locator("#tourBtnM")).toBeHidden();
  await page.locator("#tourBtn").click();
  await expect(page.locator(".tour")).toHaveCount(1);
});
