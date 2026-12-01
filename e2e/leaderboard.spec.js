import { test, expect } from "@playwright/test";
import { installMockApi, seedSession } from "./support/mock-api.js";

/** Espera a que termine el sync (GET /api/me/connections es una de sus lecturas) */
const waitSync = (api) => expect.poll(() => api.log.filter((r) => r.path === "/api/me/connections").length).toBeGreaterThanOrEqual(1);
const SARA = { userId: "00000000-0000-4000-8000-0000000000a1", name: "Sara Núñez", xp: 900 };
const TOMAS = { userId: "00000000-0000-4000-8000-0000000000a2", name: "Tomás Rey", xp: 50 };

test("ranking: general del evento y solo mis conexiones, con tu XP local en el orden", async ({ page }) => {
  // El servidor te tiene con 0 XP; el motor suma tus 100 XP locales y te pone por encima de Tomás
  const api = await installMockApi(page, { leaderboard: { event: [SARA, TOMAS], connections: [SARA] } });
  await seedSession(page);
  await page.goto("/#quests");
  await waitSync(api);
  const card = page.locator("#lbCard");
  await expect(card.locator(".lb-row")).toHaveCount(3);
  await expect(card.locator(".lb-row").nth(0)).toContainText("Sara Núñez");
  await expect(card.locator(".lb-row").nth(1)).toHaveClass(/\bme\b/);
  await expect(card.locator(".lb-row").nth(2)).toContainText("Tomás Rey");
  await expect(card.locator(".lb-row").nth(0)).toContainText("Nivel 2");
  await expect(card.locator(".chip-accent")).toHaveText("#2 de 3");
  await expect(card).not.toContainText("Solo tú por ahora");
  expect(api.log.some((r) => r.path === "/api/me/leaderboard")).toBe(true);

  await card.locator('[data-lbscope="connections"]').click();
  await expect(card.locator('[data-lbscope="connections"]')).toHaveAttribute("aria-selected", "true");
  await expect(card.locator('[data-lbscope="connections"]')).toBeFocused();
  await expect(card.locator(".lb-row")).toHaveCount(2);
  await expect(card).not.toContainText("Tomás Rey");
  await expect(card.locator(".chip-accent")).toHaveText("#2 de 2");

  await card.locator('[data-lbscope="event"]').click();
  await expect(card.locator(".lb-row")).toHaveCount(3);
});

/* #79: las dos pestañas ocupan todo el ancho de la tarjeta, mitad y mitad, y su texto se lee completo (escritorio y móvil) */
for (const [label, viewport] of [["escritorio", { width: 1280, height: 900 }], ["móvil", { width: 360, height: 780 }]]) {
  test(`ranking: las pestañas se reparten el ancho por igual (${label})`, async ({ page }) => {
    await page.setViewportSize(viewport);
    const api = await installMockApi(page, { leaderboard: { event: [SARA, TOMAS], connections: [SARA] } });
    await seedSession(page);
    await page.goto("/#quests");
    await waitSync(api);
    const card = page.locator("#lbCard"), seg = card.locator(".lb-seg");
    await expect(seg.locator("[data-lbscope]")).toHaveCount(2);
    const m = await seg.evaluate((el) => {
      const box = (n) => n.getBoundingClientRect(), s = box(el), cs = getComputedStyle(el.parentElement);
      const inner = el.parentElement.clientWidth - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight); // sin bordes ni padding
      const tabs = [...el.querySelectorAll("[data-lbscope]")].map((b) => ({ w: box(b).width, fits: b.scrollWidth <= b.clientWidth + 1, h: box(b).height }));
      return { seg: s.width, inner, tabs };
    });
    expect(Math.abs(m.seg - m.inner)).toBeLessThanOrEqual(1);
    expect(Math.abs(m.tabs[0].w - m.tabs[1].w)).toBeLessThanOrEqual(1);
    expect(m.tabs.every((t) => t.fits)).toBe(true);
    expect(Math.abs(m.tabs[0].h - m.tabs[1].h)).toBeLessThanOrEqual(1);
  });
}

test("ranking de conexiones vacío: lleva al directorio de asistentes", async ({ page }) => {
  const api = await installMockApi(page, { leaderboard: { event: [SARA], connections: [] } });
  await seedSession(page);
  await page.goto("/#quests");
  await waitSync(api);
  const card = page.locator("#lbCard");
  await expect(card.locator(".chip-accent")).toHaveText("#2 de 2");
  await card.locator('[data-lbscope="connections"]').click();
  await expect(card).toContainText("Aún no tienes conexiones en este evento");
  await expect(card.locator(".chip-accent")).toHaveText("Solo tú por ahora");
  await expect(card.locator('[data-act="goto"][data-v="red:attendeesCard"]')).toBeVisible();
});

test("ranking sin el endpoint (backend anterior): solo tú y sin pestañas", async ({ page }) => {
  const api = await installMockApi(page);
  await seedSession(page);
  await page.goto("/#quests");
  await waitSync(api);
  const card = page.locator("#lbCard");
  await expect(card.locator(".chip-accent")).toHaveText("Solo tú por ahora");
  await expect(card).toContainText("El ranking se llena con asistentes reales");
  await expect(card.locator("[data-lbscope]")).toHaveCount(0);
});

/* El nombre de otro asistente en el ranking abre su tarjeta de perfil: con los datos del directorio (cargo, intereses y
   foto/avatar) si está en él y, si no, con lo del ranking; «Enviar solicitud» hace la solicitud real por peerUserId. */
test("ranking: el nombre de un asistente abre su perfil con su cara y se puede conectar desde ahí", async ({ page }) => {
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const AV = { gender: "mujer", skin: 1, hair: "largo", hairColor: 1, outfit: 0, acc: "gafas", beard: false };
  const attendees = [{ userId: SARA.userId, name: SARA.name, initials: "SN", headline: "Data Lead · Rappi", industry: "tech", interests: ["Datos"], photoUrl: null, avatar: AV }];
  const peers = [{ userId: TOMAS.userId, name: TOMAS.name, headline: "" }]; // existe, pero no está en la página del directorio
  const api = await installMockApi(page, { leaderboard: { event: [SARA, TOMAS], connections: [] }, attendees, peers });
  await seedSession(page);
  await page.goto("/#quests");
  await waitSync(api);
  const card = page.locator("#lbCard"), modal = page.locator("#m-person"), face = modal.locator(".person-id > :first-child");
  await expect(card.locator(".lb-row")).toHaveCount(3);
  await expect(card.locator(".lb-row.me [data-avprof]")).toHaveCount(0); // tu fila no abre nada

  // Sara está en el directorio: cargo, intereses y avatar
  await expect.poll(() => api.log.some((r) => r.path === "/api/me/attendees")).toBe(true);
  await card.locator(`[data-avprof="u:${SARA.userId}"]`).click();
  await expect(modal).toBeVisible();
  await expect(page.locator("#personName")).toHaveText("Sara Núñez");
  await expect(modal).toContainText("Data Lead · Rappi");
  await expect(modal).toContainText("Datos");
  await expect(face.locator("svg.av-svg")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(modal).toBeHidden();

  // Tomás solo está en el ranking: su tarjeta abre igual (con teclado) y conectar envía la solicitud real
  const tomas = card.locator(`[data-avprof="u:${TOMAS.userId}"]`);
  await tomas.focus();
  await page.keyboard.press("Enter");
  await expect(page.locator("#personName")).toHaveText("Tomás Rey");
  await expect(face).toHaveText("TR");
  await modal.locator('[data-pact="connect"]').click();
  await expect.poll(() => api.peerRequests.length).toBe(1);
  expect(api.peerRequests[0]).toMatchObject({ peerUserId: TOMAS.userId, source: "request" });
  await expect(page.locator("#personStatus")).toContainText("Solicitud enviada");
  expect(errors).toEqual([]);
});
