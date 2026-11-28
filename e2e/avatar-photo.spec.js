import { test, expect, devices } from "@playwright/test";
import { installMockApi, seedSession, engineState, goOnline, USER_ID } from "./support/mock-api.js";
import { dismissOverlays } from "./support/ui.js";

/** Avatar y foto de perfil en la cuenta (knet-frontend#38 / #40, knet-backend#28) */
const waitSync = (api, n = 1) => expect.poll(() => api.log.filter((r) => r.path === "/api/me/connections").length).toBeGreaterThanOrEqual(n);
const AVATAR = { gender: "mujer", skin: 2, hair: "bob", hairColor: 3, outfit: 1, acc: "gafas", beard: false, frame: null };

/** Una foto PNG de 640×480 hecha en el navegador (el frontend la recorta y la pasa a WebP) */
const pngFile = async (page) => {
  const b64 = await page.evaluate(() => {
    const c = document.createElement("canvas"); c.width = 640; c.height = 480;
    const g = c.getContext("2d"), grd = g.createLinearGradient(0, 0, 640, 480);
    grd.addColorStop(0, "#A100FF"); grd.addColorStop(1, "#2F55E0"); g.fillStyle = grd; g.fillRect(0, 0, 640, 480);
    g.fillStyle = "#F5D0B5"; g.beginPath(); g.arc(320, 220, 120, 0, Math.PI * 2); g.fill();
    return c.toDataURL("image/png").split(",")[1];
  });
  return { name: "yo.png", mimeType: "image/png", buffer: Buffer.from(b64, "base64") };
};

async function openPhotoStep(page) {
  await page.locator("#appPanel [data-avedit]:visible").first().click();
  await expect(page.locator("#m-avatar")).toBeVisible();
  await page.locator("#m-avatar [data-avphoto]").first().click();
  await expect(page.locator("#m-avatar [data-phpick]")).toBeVisible();
}

test("crear el avatar lo sube a la cuenta y otro navegador lo recupera", async ({ page }) => {
  const api = await installMockApi(page);
  await seedSession(page);
  await page.goto("/#perfil");
  await waitSync(api);
  await dismissOverlays(page, 300);

  await page.locator("#appPanel [data-avedit]:visible").first().click();
  await page.locator('[data-avgender="mujer"]').click();
  await page.locator('[data-avset="acc"][data-v="gafas"]').click();
  await page.locator("[data-avsave]").click();
  await expect.poll(() => api.user.avatar && api.user.avatar.acc).toBe("gafas");
  const sent = api.profilePatches.find((b) => b.avatar);
  expect(Object.keys(sent.avatar).sort()).toEqual(["acc", "beard", "frame", "gender", "hair", "hairColor", "outfit", "skin"]);

  // «Otro navegador»: sin estado local, la cuenta trae el avatar
  await page.evaluate(() => { localStorage.removeItem("knet-demo-v1"); });
  const saved = api.user.avatar;
  await page.evaluate(() => sessionStorage.clear());
  await page.reload();
  await waitSync(api, 2);
  await expect.poll(async () => (await engineState(page)).avatar).toMatchObject({ gender: saved.gender, acc: "gafas" });
});

test("la cuenta manda: un avatar guardado en el servidor reemplaza al local y no da XP otra vez", async ({ page }) => {
  const api = await installMockApi(page, { user: { avatar: { ...AVATAR, hair: "trenzas", frame: "neon" } } });
  await seedSession(page, { extra: { avatar: { gender: "hombre", skin: 0, hair: "corto", hairColor: 0, outfit: 0, acc: "ninguno", beard: true } } });
  await page.goto("/#perfil");
  await waitSync(api);
  const A = await engineState(page);
  expect(A.avatar).toMatchObject({ gender: "mujer", hair: "trenzas" });
  expect(A.items).toContain("trenzas");       // recompensa reclamada en otro dispositivo
  expect(A.frame).toBe("neon");
  expect(A.xpLocal).toBe(100);                 // adoptarlo no suma los +50 XP de «Avatar creado»
});

test("subir una foto: se comprime a ≤ 40 KB, se ve en lugar del avatar y se puede quitar", async ({ page }) => {
  const api = await installMockApi(page);
  await seedSession(page, { extra: { avatar: { ...AVATAR } } });
  await page.goto("/#perfil");
  await waitSync(api);
  await dismissOverlays(page, 300);

  await openPhotoStep(page);
  await page.setInputFiles("#phFile", await pngFile(page));
  await expect(page.locator("#m-avatar [data-phsave]")).toBeVisible();
  await page.locator("#m-avatar [data-phsave]").click();

  await expect.poll(() => api.photos.length).toBe(1);
  expect(api.photos[0].type).toBe("image/webp");
  expect(api.photos[0].size).toBeLessThanOrEqual(40960);
  await expect.poll(async () => (await engineState(page)).photo).toContain(`/api/users/${USER_ID}/photo?v=`);
  expect((await engineState(page)).photoLocal).toBeUndefined();
  await expect(page.locator("#userChip img.me-photo")).toHaveAttribute("src", /\/api\/users\/.+\/photo\?v=\d+/);
  expect((await engineState(page)).avatar).toMatchObject({ acc: "gafas" }); // el avatar se conserva

  // Quitar la foto: vuelve el avatar
  await page.locator("#appPanel [data-avedit]:visible").first().click();
  await page.locator("#m-avatar [data-phdel]").click();
  await expect.poll(() => api.log.filter((r) => r.method === "DELETE" && r.path === "/api/me/photo").length).toBe(1);
  expect((await engineState(page)).photo).toBeNull();
  await expect(page.locator("#userChip img.me-photo")).toHaveCount(0);
});

test("offline: la foto se queda en el dispositivo y se sube al reconectar", async ({ page }) => {
  const api = await installMockApi(page);
  await seedSession(page);
  await page.goto("/#perfil");
  await waitSync(api);
  await dismissOverlays(page, 300);

  api.offline = true;
  await openPhotoStep(page);
  await page.setInputFiles("#phFile", await pngFile(page));
  await page.locator("#m-avatar [data-phsave]").click();
  let A = await engineState(page);
  expect(A.photoLocal).toMatch(/^data:image\/webp;base64,/);
  await expect.poll(async () => (await engineState(page)).outbox.map((o) => o.t)).toContain("photo");
  await expect(page.locator("#userChip img.me-photo")).toHaveAttribute("src", /^data:image\/webp/);

  await goOnline(page, api);
  await expect.poll(() => api.photos.length).toBe(1);
  await expect.poll(async () => (await engineState(page)).outbox.length).toBe(0);
  A = await engineState(page);
  expect(A.photoLocal).toBeUndefined();
  expect(A.photo).toContain("/photo?v=");
});

test("un archivo que no es imagen muestra el error y no sube nada", async ({ page }) => {
  const api = await installMockApi(page);
  await seedSession(page);
  await page.goto("/#perfil");
  await waitSync(api);
  await dismissOverlays(page, 300);
  await openPhotoStep(page);
  await page.setInputFiles("#phFile", { name: "notas.txt", mimeType: "text/plain", buffer: Buffer.from("hola") });
  await expect(page.locator("#phMsg")).toHaveClass(/is-bad/);
  await expect(page.locator("#m-avatar [data-phsave]")).toHaveCount(0);
  expect(api.photos).toHaveLength(0);
});

test("con foto se puede volver al avatar: «Usar mi avatar» pregunta antes de quitar la foto", async ({ page }) => {
  const api = await installMockApi(page);
  await seedSession(page, { extra: { avatar: { ...AVATAR } } });
  await page.goto("/#perfil");
  await waitSync(api);
  await dismissOverlays(page, 300);

  // Con avatar: «Usar mi avatar» quita la foto al momento
  await openPhotoStep(page);
  await page.setInputFiles("#phFile", await pngFile(page));
  await page.locator("#m-avatar [data-phsave]").click();
  await expect.poll(() => api.photos.length).toBe(1);
  await page.locator("#appPanel [data-avedit]:visible").first().click();
  // Primero pregunta: «No» conserva la foto
  await page.locator("#m-avatar [data-phavatar]").click();
  await expect(page.locator("#phConfirmT")).toBeFocused();
  await page.locator("#m-avatar [data-phavno]").click();
  await expect(page.locator("#phConfirmT")).toHaveCount(0);
  expect(api.log.some((r) => r.method === "DELETE" && r.path === "/api/me/photo")).toBe(false);
  await expect(page.locator("#userChip img.me-photo")).toHaveCount(1);
  // «Sí» la quita
  await page.locator("#m-avatar [data-phavatar]").click();
  await page.locator("#m-avatar [data-phavyes]").click();
  await expect.poll(() => api.log.filter((r) => r.method === "DELETE" && r.path === "/api/me/photo").length).toBe(1);
  await expect(page.locator("#m-avatar [data-avsave]")).toBeVisible();
  await expect(page.locator("#userChip img.me-photo")).toHaveCount(0);
  await expect(page.locator("#userChip .av-svg")).toHaveCount(1);
  expect((await engineState(page)).photo).toBeNull();
});

test("sin avatar: con foto, crear un avatar lo deja en lugar de la foto", async ({ page }) => {
  const api = await installMockApi(page);
  await seedSession(page);
  await page.goto("/#perfil");
  await waitSync(api);
  await dismissOverlays(page, 300);

  await openPhotoStep(page);
  await page.setInputFiles("#phFile", await pngFile(page));
  await page.locator("#m-avatar [data-phsave]").click();
  await expect.poll(() => api.photos.length).toBe(1);
  await page.locator("#appPanel [data-avedit]:visible").first().click();
  await page.locator("#m-avatar [data-phavatar]").click();
  await page.locator("#m-avatar [data-phavyes]").click();
  expect(api.log.some((r) => r.method === "DELETE" && r.path === "/api/me/photo")).toBe(false); // aún no hay avatar al que volver
  await page.locator('[data-avgender="neutro"]').click();
  await page.locator("[data-avsave]").click();
  await expect.poll(() => api.log.filter((r) => r.method === "DELETE" && r.path === "/api/me/photo").length).toBe(1);
  await expect.poll(() => api.user.avatar && api.user.avatar.gender).toBe("neutro");
  await expect(page.locator("#userChip .av-svg")).toHaveCount(1);
});

test.describe("en un teléfono", () => {
  test.use({ viewport: devices["Pixel 7"].viewport, hasTouch: true, isMobile: true, userAgent: devices["Pixel 7"].userAgent });

  test("«Tomar foto» abre la cámara del teléfono (capture) y la foto se sube comprimida", async ({ page }) => {
    const api = await installMockApi(page);
    await seedSession(page, { extra: { avatar: { ...AVATAR } } });
    await page.goto("/#perfil");
    await waitSync(api);
    await dismissOverlays(page, 300);
    await page.locator("#appPanel [data-avedit]:visible").first().tap();
    await page.locator("#m-avatar [data-avphoto]").first().tap();
    await expect(page.locator("#avTitle")).toBeInViewport(); // el paso empieza arriba
    const [chooser] = await Promise.all([page.waitForEvent("filechooser"), page.locator("#m-avatar [data-phcam]").tap()]);
    expect(await chooser.element().getAttribute("capture")).toBe("user");
    await expect(page.locator("#phVideo")).toHaveCount(0); // sin vista previa de getUserMedia: cámara nativa
    await chooser.setFiles(await pngFile(page));
    await page.locator("#m-avatar [data-phsave]").tap();
    await expect.poll(() => api.photos.length).toBe(1);
    expect(api.photos[0].type).toBe("image/webp");
    expect(api.photos[0].size).toBeLessThanOrEqual(40960);
  });
});
