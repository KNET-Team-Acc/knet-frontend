import { test, expect } from "@playwright/test";
import { installMockApi, seedSession, engineState } from "./support/mock-api.js";

/** knet-frontend#36: aforo, inscritos, calificaciones, varios temas por charla y panel responsive */
const waitSync = (api, n = 1) => expect.poll(() => api.log.filter((r) => r.path === "/api/me/connections").length).toBeGreaterThanOrEqual(n);
const card = (page) => page.locator("#orgCard");
const msg = (page) => card(page).locator(".org-msg");

const DAYS = ["2027-06-10", "2027-06-11"];
const INFO = { tone: ["#1E1452", "#0E3A4A"], accent: "#BE82FF", lema: "Datos", para: "Equipos", formato: ["Presencial"], agenda: [], llevas: [] };
const reg = (n, extra = {}) => ({ userId: `99999999-0000-4000-8000-${String(n).padStart(12, "0")}`, name: `Asistente ${n}`, email: `asistente${n}@knet.test`, role: "Analista", company: "Acme", industry: "tech", createdAt: "2027-05-01T15:00:00Z", ...extra });
const EV = {
  id: "o000000036", name: "Foro de Datos 2027", city: "Bogotá", description: "Evento de prueba del aforo y las calificaciones.", status: "published",
  days: DAYS, info: INFO, tags: ["Datos", "IA"], industries: ["tech"], capacity: 3,
  regs: [reg(1, { company: "=HYPERLINK(\"x\")" }), reg(2), reg(3)],
  surveys: [
    { sessionCode: null, sessionTitle: null, rating: 5, answers: { aspects: {}, nps: 9, best: ["Las charlas"] }, comment: "Muy útil", createdAt: "2027-06-12T10:00:00Z" },
    { sessionCode: "o000000036:0:0", sessionTitle: "Apertura", rating: 3, answers: { aspects: {}, nps: null, best: [] }, comment: "", createdAt: "2027-06-12T11:00:00Z" },
  ],
  sessions: [{ id: 1, code: "o000000036:0:0", eventId: "o000000036", day: 0, slot: 0, time: "09:00", kind: "Keynote", title: "Apertura", room: "Auditorio", speaker: "", tag: "Datos", tags: ["Datos", "Mi tema propio"] }],
};

async function openCreator(page, api) {
  await page.goto("/#miseventos");
  await waitSync(api);
  await expect.poll(async () => (await engineState(page)).accountRole).toMatch(/organizer|admin/);
  await page.locator("#orgTab").click();
}

test("organizador: ve el aforo lleno, la lista de inscritos (con CSV) y las calificaciones", async ({ page }) => {
  const api = await installMockApi(page, { user: { accountRole: "organizer" }, adminEvents: [EV] });
  await seedSession(page);
  await openCreator(page, api);

  const item = card(page).locator(`[data-org-ev="${EV.id}"]`);
  await expect(item).toContainText("3/3 inscritos");
  await expect(item.locator(".org-cap.is-full")).toContainText("Completo");

  // Inscritos
  await item.locator('[data-org="regs"]').click();
  await expect(card(page).locator(".pcard-t")).toHaveText(EV.name);
  await expect(card(page).locator(".org-tr:not(.org-th)")).toHaveCount(3);
  await expect(card(page)).toContainText("1–3 de 3");
  // El correo solo lo ve el admin (responsable de los datos): el organizador no tiene esa columna
  await expect(card(page).locator(".org-th")).not.toContainText("Correo");
  await expect(card(page)).not.toContainText("@knet.test");
  const [dl] = await Promise.all([page.waitForEvent("download"), card(page).locator('[data-org="csv"]').click()]);
  expect(dl.suggestedFilename()).toBe(`inscritos-${EV.id}.csv`);
  const csv = await (await dl.createReadStream()).toArray().then((c) => Buffer.concat(c).toString("utf8"));
  expect(csv.charCodeAt(0)).toBe(0xfeff); // BOM para Excel
  expect(csv).toContain("Nombre,Cargo,Empresa,Industria,Inscripción");
  expect(csv).toContain("Asistente 2,Analista,Acme,tech");
  expect(csv).not.toContain("@knet.test");
  expect(csv).toContain(`"'=HYPERLINK(""x"")"`); // sin fórmulas inyectadas en la hoja

  // Calificaciones
  await card(page).locator('[data-org="rates"]').click();
  await expect(card(page).locator(".org-rate-avg b")).toHaveText("4.0");
  await expect(card(page)).toContainText("2 respuestas");
  await expect(card(page)).toContainText("NPS medio 9.0/10");
  await expect(card(page).locator(".org-notes li")).toHaveCount(1); // solo la que tiene comentario o «lo mejor»
  await expect(card(page).locator(".org-notes")).toContainText("Muy útil");
  await card(page).locator('[data-org="vback"]').click();
  await expect(item).toBeVisible();
});

test("admin: ve el correo de los inscritos, también en el CSV", async ({ page }) => {
  const api = await installMockApi(page, { user: { accountRole: "admin" }, adminEvents: [EV] });
  await seedSession(page);
  await openCreator(page, api);
  await card(page).locator('[data-org="scope"][data-v="all"]').click();
  await card(page).locator(`[data-org-ev="${EV.id}"] [data-org="regs"]`).click();
  await expect(card(page).locator(".org-th")).toContainText("Correo");
  await expect(card(page)).toContainText("asistente2@knet.test");
  const [dl] = await Promise.all([page.waitForEvent("download"), card(page).locator('[data-org="csv"]').click()]);
  const csv = await (await dl.createReadStream()).toArray().then((c) => Buffer.concat(c).toString("utf8"));
  expect(csv).toContain("Nombre,Correo,Cargo,Empresa,Industria,Inscripción");
  expect(csv).toContain("Asistente 2,asistente2@knet.test,Analista,Acme,tech");
});

test("organizador: el aforo no puede quedar por debajo de los inscritos (error en su sitio sin perder lo escrito)", async ({ page }) => {
  const api = await installMockApi(page, { user: { accountRole: "organizer" }, adminEvents: [EV] });
  await seedSession(page);
  await openCreator(page, api);
  await card(page).locator(`[data-org-ev="${EV.id}"] [data-org="edit"]`).click();
  const f = card(page).locator('[data-org-form="details"]');
  await expect(f.locator('[name="capacity"]')).toHaveValue("3");
  await f.locator('[name="capacity"]').fill("2");
  await f.locator('[name="description"]').fill("Descripción editada que no se debe perder al fallar.");
  await f.locator('button[type="submit"]').click();
  await expect(msg(page)).toHaveText("Ya hay 3 inscritos: el aforo no puede ser menor.");
  await expect(f.locator('[name="description"]')).toHaveValue("Descripción editada que no se debe perder al fallar.");
  // El servidor también lo rechaza si la validación local no lo ve (p. ej. otro inscrito mientras tanto)
  api.admin.get(EV.id).regs.push(reg(4));
  await f.locator('[name="capacity"]').fill("3");
  await f.locator('button[type="submit"]').click();
  await expect(msg(page)).toHaveText("Ya hay 4 inscritos: el aforo no puede ser menor.");
  await f.locator('[name="capacity"]').fill("");
  await f.locator('button[type="submit"]').click();
  await expect(card(page).locator(".org-step.is-cur")).toContainText("Días y agenda");
  expect(api.admin.get(EV.id).capacity).toBeNull();
});

test("organizador: una charla con varios temas, incluido uno propio, y se ven en la agenda del asistente", async ({ page }) => {
  const api = await installMockApi(page, { user: { accountRole: "organizer" }, adminEvents: [{ ...EV, sessions: [], regs: [] }] });
  await seedSession(page);
  await openCreator(page, api);
  await card(page).locator(`[data-org-ev="${EV.id}"] [data-org="edit"]`).click();
  await card(page).locator('[data-org="step"][data-v="2"]').first().click();
  const f = card(page).locator('[data-org-form="session"]');
  await f.locator('[name="title"]').fill("Datos en la nube");
  // Del catálogo (GET /api/topics) y del evento
  await f.locator("#orgTopicQ").fill("ciber");
  await f.locator('[data-org="topicAdd"][data-v="Ciberseguridad"]').click();
  await f.locator('[data-org="topicAdd"][data-v="Datos"]').click();
  // Uno propio con Enter (no envía la charla)
  await f.locator("#orgTopicQ").fill("Mi tema <propio>");
  await f.locator("#orgTopicQ").press("Enter");
  await expect(f.locator(".org-tchip")).toHaveText(["Ciberseguridad", "Datos", "Mi tema propio"]);
  expect(api.admin.get(EV.id).sessions).toHaveLength(0);
  await f.locator('.org-tchip button[aria-label="Quitar Datos"]').click();
  await expect(f.locator(".org-tchip")).toHaveCount(2);
  await expect(f.locator('[name="title"]')).toHaveValue("Datos en la nube"); // el selector no repinta el resto del formulario
  await f.locator('button[type="submit"]').click();
  await expect.poll(() => api.admin.get(EV.id).sessions.length).toBe(1);
  expect(api.admin.get(EV.id).sessions[0]).toMatchObject({ tags: ["Ciberseguridad", "Mi tema propio"], tag: "Ciberseguridad" });
  await expect(card(page).locator(".org-ttags").first()).toContainText("Mi tema propio");
  await expect(card(page).locator(".org-tchip")).toHaveCount(0); // el formulario queda listo para otra charla

  // Hasta 6 temas
  for (const x of ["a1", "a2", "a3", "a4", "a5", "a6"]) { await f.locator("#orgTopicQ").fill(x); await f.locator("#orgTopicQ").press("Enter"); }
  await expect(f.locator(".org-tchip")).toHaveCount(6);
  await expect(f.locator("#orgTopicQ")).toHaveCount(0);
  await expect(f).toContainText("Máximo 6 temas por charla.");
});

test("asistente: un evento lleno muestra «Aforo completo» y la agenda muestra los temas de cada charla", async ({ page }) => {
  const FULL = { ...EV, id: "o000000037", name: "Taller lleno", capacity: 1, regs: [reg(9)] };
  const api = await installMockApi(page, { adminEvents: [FULL, EV], registrations: [EV.id] });
  await seedSession(page, { extra: { events: [EV.id], sel: { main: { ev: EV.id, day: 0 } } } });
  await page.goto("/#miseventos");
  await waitSync(api);
  await expect.poll(async () => ((await engineState(page)).apiEvents || []).map((e) => e.id)).toContain(FULL.id);
  await page.locator('#appPanel [data-meview="explore"]').click();
  const fullCard = page.locator(`#ev-${FULL.id}`);
  await expect(fullCard.locator(".is-full")).toHaveText("Aforo completo");
  await expect(fullCard.locator(".is-full")).toBeDisabled();
  await expect(fullCard.locator('[data-act="evsave"]')).toHaveCount(0);

  // Agenda oficial del evento hosted (llega con el detalle, GET /api/events/:id)
  await expect.poll(async () => ((await engineState(page)).apiEvents || []).find((e) => e.id === EV.id)?.sessions?.[0]?.tags).toEqual(["Datos", "Mi tema propio"]);
  await page.goto("/#agenda");
  await expect(page.locator("#agendaCard .ses-tags").first()).toContainText("Mi tema propio");
});

test("asistente: si el servidor responde 409 event_full se deshace la inscripción y sale de la cola", async ({ page }) => {
  const OPEN = { ...EV, id: "o000000038", name: "Meetup con cupos", capacity: 50, regs: [] };
  const api = await installMockApi(page, { adminEvents: [OPEN], full: [OPEN.id] }); // el listado aún no lo marca lleno
  await seedSession(page);
  await page.goto("/#miseventos");
  await waitSync(api);
  await expect.poll(async () => ((await engineState(page)).apiEvents || []).map((e) => e.id)).toContain(OPEN.id);
  await page.locator('#appPanel [data-meview="explore"]').click();
  await page.locator(`#ev-${OPEN.id} [data-act="evsave"]`).first().click();
  await expect(page.locator(".toast").last()).toContainText("Este evento completó su aforo");
  await expect.poll(async () => (await engineState(page)).events).not.toContain(OPEN.id);
  const A = await engineState(page);
  expect(A.outbox.filter((o) => o.t === "reg")).toEqual([]);
  expect(api.registrations.has(OPEN.id)).toBe(false);
  await expect(page.locator(`#ev-${OPEN.id} .is-full`)).toHaveText("Aforo completo");
});

test("asistente: la encuesta de satisfacción llega al servidor", async ({ page }) => {
  const AT = 1767225600000, hid = `ev:and@${AT}`;
  const api = await installMockApi(page);
  await seedSession(page, { extra: { ended: { "ev:and": AT },
    notifs: [{ id: "n1", type: "survey", title: "¿Qué tal estuvo el evento?", sub: "Responde la encuesta", at: Date.now(), read: false, hid }] } });
  await page.goto("/#perfil");
  await waitSync(api);
  await page.locator("#notifBtn").click();
  await page.locator(`#notifPanel [data-nsurvey="${hid}"]`).click();
  await page.locator('#svBody [data-svstar="rating"][data-v="4"]').click();
  await page.locator('#svBody [data-svstar="contenido"][data-v="5"]').click();
  await page.locator('#svBody [data-svnps="8"]').click();
  await page.locator('#svBody [data-svbest="El networking"]').click();
  await page.fill("#svComment", "Más tiempo para preguntas");
  await page.locator("#svBody [data-svsend]").click();
  await expect.poll(() => api.surveysSent.length).toBe(1);
  expect(api.surveysSent[0]).toEqual({ eventId: "and", body: { rating: 4, aspects: { contenido: 5 }, nps: 8, best: ["El networking"], comment: "Más tiempo para preguntas" } });
});

for (const [w, h] of [[360, 760], [768, 1024], [1280, 860]]) {
  test(`admin: el panel no tiene scroll horizontal a ${w}px`, async ({ page }) => {
    await page.setViewportSize({ width: w, height: h });
    const api = await installMockApi(page, { user: { accountRole: "admin" }, adminEvents: [{ ...EV, owner: { id: "99999999-0000-4000-8000-000000000077", name: "Laura Organizadora con un nombre bastante largo", email: "laura@knet.test" } }] });
    await seedSession(page);
    await page.goto("/#miseventos");
    await waitSync(api);
    await expect.poll(async () => (await engineState(page)).accountRole).toBe("admin");
    const noOverflow = () => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1);
    await expect.poll(noOverflow).toBe(true);
    await page.locator("#orgTab").click();
    await card(page).locator('[data-org="scope"][data-v="all"]').click();
    await expect(card(page).locator(`[data-org-ev="${EV.id}"]`)).toBeVisible();
    await expect.poll(noOverflow).toBe(true);
    await card(page).locator(`[data-org-ev="${EV.id}"] [data-org="regs"]`).click();
    await expect(card(page).locator(".org-tr:not(.org-th)")).toHaveCount(3);
    await expect.poll(noOverflow).toBe(true);
    await card(page).locator('[data-org="rates"]').click();
    await expect(card(page).locator(".org-rate")).toBeVisible();
    await expect.poll(noOverflow).toBe(true);
    if (w <= 1024) {
      const small = await card(page).locator(".pcard-h .btn").evaluateAll((els) => els.filter((b) => b.getBoundingClientRect().height < 44).length);
      expect(small).toBe(0); // botones de al menos 44 px en el teléfono y la tableta
    }
    await page.goto("/#perfil");
    await expect.poll(noOverflow).toBe(true);
  });
}
