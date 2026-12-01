import { test, expect } from "@playwright/test";
import { installMockApi, seedSession, engineState, USER_ID } from "./support/mock-api.js";

/** Imagen de la cuenta admin (knet-frontend#99): subir, vista previa, descartar, guardar, persistir y quitar */
const waitSync = (api, n = 1) => expect.poll(() => api.log.filter((r) => r.path === "/api/me/connections").length).toBeGreaterThanOrEqual(n);
const AVATAR = { gender: "mujer", skin: 2, hair: "bob", hairColor: 3, outfit: 1, acc: "gafas", beard: false, frame: null };

const pngFile = async (page) => {
  const b64 = await page.evaluate(() => {
    const c = document.createElement("canvas"); c.width = 640; c.height = 480;
    const g = c.getContext("2d"); g.fillStyle = "#2F55E0"; g.fillRect(0, 0, 640, 480);
    g.fillStyle = "#F5D0B5"; g.beginPath(); g.arc(320, 220, 120, 0, Math.PI * 2); g.fill();
    return c.toDataURL("image/png").split(",")[1];
  });
  return { name: "admin.png", mimeType: "image/png", buffer: Buffer.from(b64, "base64") };
};
const card = (page) => page.locator("#adminCard");
const deletes = (api) => api.log.filter((r) => r.method === "DELETE" && r.path === "/api/me/photo").length;

async function openAdmin(page, extra) {
  const api = await installMockApi(page, { user: { accountRole: "admin" } });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await seedSession(page, extra ? { extra } : undefined);
  await page.goto("/#perfil");
  await waitSync(api);
  await expect.poll(async () => (await engineState(page)).accountRole).toBe("admin");
  await expect(card(page)).toBeVisible();
  return { api, errors };
}

test("admin: sube su imagen con vista previa, descarta, guarda y la conserva en una nueva sesión", async ({ page }) => {
  // Con un avatar ilustrado guardado de antes: la cuenta admin muestra iniciales, no el avatar
  const { api, errors } = await openAdmin(page, { avatar: { ...AVATAR } });
  await expect(card(page).locator(".adm-photo .team-avatar")).toBeVisible();
  await expect(card(page).locator(".adm-photo img.me-photo, .adm-photo .av-svg")).toHaveCount(0);
  await expect(card(page).locator("[data-admphoto]")).toHaveText("Subir imagen");

  await card(page).locator("[data-admphoto]").click();
  const modal = page.locator("#m-avatar");
  await expect(modal).toBeVisible();
  await expect(modal.locator("#avTitle")).toHaveText("Imagen de tu cuenta de gestión");
  await expect(modal).toContainText("hasta 25 MB");
  await expect(modal.locator("[data-phavatar], [data-avphoto], [data-avgender]")).toHaveCount(0); // sin avatar ni XP
  await expect(modal.locator("[data-phsave]")).toHaveCount(0);

  // Formato inválido: error claro, nada que guardar
  await page.setInputFiles("#phFile", { name: "notas.pdf", mimeType: "application/pdf", buffer: Buffer.from("%PDF-1.4") });
  await expect(page.locator("#phMsg")).toHaveClass(/is-bad/);
  await expect(page.locator("#phMsg")).toContainText("no es una imagen");
  await expect(modal.locator("[data-phsave]")).toHaveCount(0);
  // Archivo vacío
  await page.setInputFiles("#phFile", { name: "vacia.png", mimeType: "image/png", buffer: Buffer.alloc(0) });
  await expect(page.locator("#phMsg")).toHaveClass(/is-bad/);

  // Vista previa y «Descartar»: no se guarda nada
  await page.setInputFiles("#phFile", await pngFile(page));
  await expect(modal.locator(".ph-face img.me-photo")).toHaveAttribute("src", /^data:image\/(webp|jpeg)/);
  await expect(modal.locator("[data-phsave]")).toBeFocused();
  await modal.locator("[data-phdiscard]").click();
  await expect(modal.locator("[data-phsave]")).toHaveCount(0);
  await expect(page.locator("#phMsg")).toContainText("Descartaste la vista previa");
  await expect(modal.locator("[data-phpick]")).toBeFocused();
  expect(api.photos).toHaveLength(0);

  // Cerrar sin guardar (cancelar) tampoco sube nada
  await page.setInputFiles("#phFile", await pngFile(page));
  await page.keyboard.press("Escape");
  await expect(modal).toBeHidden();
  expect(api.photos).toHaveLength(0);
  await expect(card(page).locator("img.me-photo")).toHaveCount(0);

  // Guardar: se sube comprimida y se ve en la tarjeta, la barra lateral y la insignia
  await card(page).locator("[data-admphoto]").click();
  await page.setInputFiles("#phFile", await pngFile(page));
  await modal.locator("[data-phsave]").click();
  await expect(modal).toBeHidden();
  await expect.poll(() => api.photos.length).toBe(1);
  expect(api.photos[0].type).toBe("image/webp");
  expect(api.photos[0].size).toBeLessThanOrEqual(40960);
  await expect.poll(async () => (await engineState(page)).photo).toContain(`/api/users/${USER_ID}/photo?v=`);
  await expect(card(page).locator(".adm-photo img.me-photo")).toHaveAttribute("src", /\/api\/users\/.+\/photo\?v=\d+/);
  await expect(page.locator("#sideMe img.me-photo")).toHaveCount(1);
  await expect(page.locator("#userChip img.me-photo")).toHaveCount(1);
  await expect(card(page).locator("[data-admphoto]")).toHaveText("Cambiar imagen");

  // Nueva sesión en el navegador (sin estado local): la cuenta trae la imagen
  await page.evaluate(() => { localStorage.removeItem("knet-demo-v1"); sessionStorage.clear(); });
  await page.reload();
  await waitSync(api, 2);
  await expect(card(page).locator(".adm-photo img.me-photo")).toHaveAttribute("src", /\/api\/users\/.+\/photo\?v=\d+/);

  // Reemplazar: una segunda subida
  await card(page).locator("[data-admphoto]").click();
  await expect(modal.locator("[data-phdel]")).toBeVisible();
  await page.setInputFiles("#phFile", await pngFile(page));
  await modal.locator("[data-phsave]").click();
  await expect.poll(() => api.photos.length).toBe(2);

  // Quitar: vuelven las iniciales y el paso sigue abierto
  await card(page).locator("[data-admphoto]").click();
  await modal.locator("[data-phdel]").click();
  await expect.poll(() => deletes(api)).toBe(1);
  await expect(modal.locator("[data-phpick]")).toBeFocused();
  await expect(modal.locator(".ph-face .team-avatar")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(card(page).locator(".adm-photo .team-avatar")).toBeVisible();
  await expect(card(page).locator("img.me-photo")).toHaveCount(0);
  await expect(card(page).locator("[data-admphoto]")).toHaveText("Subir imagen");
  expect((await engineState(page)).photo).toBeNull();
  expect(errors).toEqual([]);
});

test("admin en móvil: el botón de imagen cabe en la tarjeta sin desbordes", async ({ page }) => {
  await page.setViewportSize({ width: 320, height: 700 });
  await openAdmin(page);
  const btn = card(page).locator("[data-admphoto]");
  await expect(btn).toBeVisible();
  const [b, c] = await Promise.all([btn.boundingBox(), card(page).boundingBox()]);
  expect(b.x + b.width).toBeLessThanOrEqual(c.x + c.width);
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBe(0);
  await btn.click();
  await expect(page.locator("#m-avatar [data-phpick]")).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBe(0);
});
