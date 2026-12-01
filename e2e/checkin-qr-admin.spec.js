import { test, expect } from "@playwright/test";
import { installMockApi, seedSession, engineState } from "./support/mock-api.js";

/**
 * knet-frontend#107: el admin consulta, descarga e imprime el QR firmado de cada charla de los eventos del panel
 * (GET /api/admin/events/:id/checkin-codes, knet-backend#44). Los eventos del catálogo no tienen QR oficial.
 */
const waitSync = (api, n = 1) => expect.poll(() => api.log.filter((r) => r.path === "/api/me/connections").length).toBeGreaterThanOrEqual(n);
const card = (page) => page.locator("#orgCard");
const INFO = { tone: ["#1E1452", "#0E3A4A"], accent: "#BE82FF", lema: "Datos", para: "Equipos", formato: ["Presencial"], agenda: [], llevas: [] };
const ses = (id, day, slot, time, title, extra = {}) => ({ id: day * 10 + slot, code: `${id}:${day}:${slot}`, eventId: id, day, slot, time, kind: "Charla", title, room: "Sala Norte", speaker: "", tag: "Datos", tags: ["Datos"], ...extra });
const EV = {
  id: "o000000107", name: "Foro de QR 2027", city: "Bogotá", description: "Evento del panel con dos días de charlas.", status: "published",
  days: ["2027-06-10", "2027-06-11"], info: INFO, tags: ["Datos"], industries: ["tech"], capacity: null, regs: [], surveys: [],
  sessions: [
    ses("o000000107", 1, 0, "09:00", "Cierre con casos reales"),
    ses("o000000107", 0, 1, "11:00", "Panel de gobierno de datos", { speaker: "Laura Gómez" }),
    ses("o000000107", 0, 0, "08:30", "Apertura <con> datos", { room: "Auditorio" }),
  ],
};
const DRAFT = { ...EV, id: "o000000108", name: "Taller en borrador", status: "draft", sessions: [ses("o000000108", 0, 0, "10:00", "Taller práctico")] };
const EMPTY = { ...EV, id: "o000000109", name: "Evento sin charlas", status: "draft", sessions: [] };

async function openPanel(page, opts = {}) {
  const api = await installMockApi(page, { user: { accountRole: "admin" }, adminEvents: [EV, DRAFT, EMPTY], ...opts });
  // window.print() falso: guarda qué carteles había en #orgPrint al imprimir
  await page.addInitScript(() => {
    window.__printed = [];
    window.print = () => { window.__printed.push([...document.querySelectorAll("#orgPrint .org-poster")].map((p) => ({ code: p.dataset.qrCode, text: p.textContent, qr: !!p.querySelector("svg path") }))); };
  });
  await seedSession(page);
  await page.goto("/#miseventos");
  await waitSync(api);
  await expect.poll(async () => (await engineState(page)).accountRole).toBe("admin");
  await page.locator("#orgTab").click();
  await expect(card(page).locator(`[data-org-ev="${EV.id}"]`)).toBeVisible();
  return api;
}
const qrGets = (api, id) => api.log.filter((r) => r.path === `/api/admin/events/${id}/checkin-codes`).length;

test("admin: ve el QR de cada charla por día, lo descarga en SVG e imprime un cartel por charla", async ({ page }) => {
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const api = await openPanel(page);
  await card(page).locator(`[data-org-ev="${EV.id}"] [data-org="qr"]`).click();

  const c = card(page);
  await expect(c.locator(".pcard-k")).toHaveText("QR de check-in");
  await expect(c.locator('[data-org="qr"][aria-current="page"]')).toBeVisible();
  await expect(c).toContainText("Es estático: imprímelo una vez");
  await expect(c.locator(".org-msg.is-warn")).toHaveCount(0); // publicado: sin aviso de borrador
  // Agrupadas por día y en orden de hora, cada una con su QR
  const items = c.locator(".org-qr-item");
  await expect(items).toHaveCount(3);
  expect(await items.evaluateAll((li) => li.map((x) => x.dataset.qrCode))).toEqual([`${EV.id}:0:0`, `${EV.id}:0:1`, `${EV.id}:1:0`]);
  await expect(c.locator(".org-qr-day h3")).toHaveText([/^Día 1 · /, /^Día 2 · /]);
  await expect(items.first()).toContainText("Apertura <con> datos"); // escapado, no HTML
  await expect(items.first()).toContainText("08:30 · Auditorio");
  await expect(items.nth(1)).toContainText("Laura Gómez");
  await expect(items.first().locator("svg[role=img] path")).toHaveCount(1);
  await expect(items.first().locator("svg[role=img]")).toHaveAttribute("aria-label", "QR de check-in de «Apertura <con> datos»");
  expect(qrGets(api, EV.id)).toBe(1);

  // Descargar en SVG
  const [dl] = await Promise.all([page.waitForEvent("download"), items.first().locator('[data-org="qrsvg"]').click()]);
  expect(dl.suggestedFilename()).toBe(`qr-checkin-${EV.id}-0-0.svg`);
  const svg = await (await dl.createReadStream()).toArray().then((b) => Buffer.concat(b).toString("utf8"));
  expect(svg.startsWith('<svg xmlns="http://www.w3.org/2000/svg"')).toBe(true);

  // Imprimir todos: un cartel por charla, en orden; e imprimir solo uno
  await c.locator('[data-org="qrprint"][data-v=""]').click();
  let printed = await page.evaluate(() => window.__printed);
  expect(printed[0].map((p) => p.code)).toEqual([`${EV.id}:0:0`, `${EV.id}:0:1`, `${EV.id}:1:0`]);
  expect(printed[0].every((p) => p.qr)).toBe(true);
  expect(printed[0][0].text).toContain("Check-in KNET · Foro de QR 2027");
  expect(printed[0][0].text).toContain("Apertura <con> datos");
  expect(printed[0][0].text).toContain("escanea este código");
  await items.nth(2).locator('[data-org="qrprint"]').click();
  printed = await page.evaluate(() => window.__printed);
  expect(printed[1].map((p) => p.code)).toEqual([`${EV.id}:1:0`]);
  await expect(page.locator("#orgPrint")).toBeHidden(); // en pantalla los carteles no se ven
  await page.evaluate(() => window.dispatchEvent(new Event("afterprint")));
  await expect(page.locator("#orgPrint")).toHaveCount(0);

  // Volver a la lista
  await c.locator('[data-org="vback"]').click();
  await expect(card(page).locator(`[data-org-ev="${EV.id}"]`)).toBeVisible();
  expect(errors).toEqual([]);
});

test("admin: evento en borrador (aviso), sin charlas (vacío) y del catálogo (sin QR oficial, sin pedir códigos)", async ({ page }) => {
  const api = await openPanel(page);
  await card(page).locator(`[data-org-ev="${DRAFT.id}"] [data-org="qr"]`).click();
  await expect(card(page).locator(".org-msg.is-warn")).toContainText("El evento está en borrador: los QR ya funcionan");
  await expect(card(page).locator(".org-qr-item")).toHaveCount(1);

  await card(page).locator('[data-org="vback"]').click();
  await card(page).locator(`[data-org-ev="${EMPTY.id}"] [data-org="qr"]`).click();
  await expect(card(page).locator(".org-qr-none")).toContainText("Este evento aún no tiene charlas");
  await expect(card(page).locator('[data-org="qrprint"]')).toHaveCount(0);

  // Catálogo (lista «Todos los eventos»): explica que no hay QR oficial y no llama a checkin-codes
  await card(page).locator('[data-org="vback"]').click();
  await card(page).locator('[data-org="scope"][data-v="all"]').click();
  await card(page).locator('[data-org-ev="and"] [data-org="qr"]').click();
  await expect(card(page).locator(".org-qr-none")).toContainText("Los eventos del catálogo no tienen QR oficial de check-in");
  await expect(card(page).locator(".org-qr-item")).toHaveCount(0);
  expect(qrGets(api, "and")).toBe(0);
});

test("admin en inglés: la vista y los carteles salen traducidos", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("knet-lang", "en"));
  await openPanel(page);
  await card(page).locator(`[data-org-ev="${EV.id}"] [data-org="qr"]`).click();
  await expect(card(page).locator(".pcard-k")).toHaveText("Check-in QR");
  await expect(card(page)).toContainText("One signed QR per talk");
  await expect(card(page).locator(".org-qr-day h3").first()).toContainText("Day 1 · ");
  await card(page).locator('[data-org="qrprint"][data-v=""]').click();
  const printed = await page.evaluate(() => window.__printed);
  expect(printed[0][0].text).toContain("KNET check-in");
  expect(printed[0][0].text).toContain("scan this code to record your attendance");
});

/* Regresión del diseño tras #107: con el tercer botón, el título de la tarjeta se quedaba sin ancho y se partía letra por letra */
for (const [vp, width, height] of [["escritorio", 1280, 900], ["móvil", 390, 844]]) {
  test(`lista del panel (${vp}): el título conserva su ancho y las acciones no se salen de la tarjeta`, async ({ page }) => {
    await page.setViewportSize({ width, height });
    await openPanel(page);
    await card(page).locator('[data-org="scope"][data-v="all"]').click();
    for (const id of [EV.id, "and"]) {
      const item = card(page).locator(`[data-org-ev="${id}"]`);
      await expect(item).toBeVisible();
      const box = await item.boundingBox(), title = await item.locator(".org-item-t").boundingBox();
      expect(title.width).toBeGreaterThan(Math.min(240, box.width * 0.5)); // antes: ~10 px
      expect(title.height).toBeLessThan(80); // a lo sumo un par de líneas, no una columna de letras
      for (const b of await item.locator(".org-item-a .btn, .org-item-a .pill-btn").all()) {
        const r = await b.boundingBox();
        expect(r.x + r.width).toBeLessThanOrEqual(box.x + box.width + 1);
      }
    }
    // Vista interna: el aviso del catálogo es compacto
    await card(page).locator('[data-org-ev="and"] [data-org="qr"]').click();
    const note = card(page).locator(".org-qr-none");
    await expect(note).toBeVisible();
    expect((await note.boundingBox()).height).toBeLessThan(width < 500 ? 140 : 80);
    await expect(card(page).locator('.org-vtabs [aria-current="page"]')).toHaveAttribute("data-org", "qr");
  });
}
