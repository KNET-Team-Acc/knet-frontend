import { test, expect } from "@playwright/test";
import { checkinByScan } from "./support/camera.js";
import { installMockApi, seedSession, engineState, MOCK_API } from "./support/mock-api.js";

/** Espera a que termine el sync inicial (GET /api/me/connections es una de sus lecturas) */
const waitSync = (api, n = 1) => expect.poll(() => api.log.filter((r) => r.path === "/api/me/connections").length).toBeGreaterThanOrEqual(n);
const card = (page) => page.locator("#orgCard");
const msg = (page) => card(page).locator(".org-msg");

/* knet-frontend#65: crear eventos es solo de la cuenta admin. Asistente y organizer: sin botones ni panel, y #creador
   lleva a «Mis inscripciones». */
for (const role of ["attendee", "organizer"]) {
  test(`${role}: no ve ningún botón para crear eventos ni puede abrir el panel de creador por URL`, async ({ page }) => {
    const api = await installMockApi(page, { user: { accountRole: role } });
    await seedSession(page);
    await page.goto("/#miseventos");
    await waitSync(api);
    await expect(page.locator(".me-seg .me-seg-b").first()).toBeVisible();
    await expect(page.locator("#orgTab")).toHaveCount(0);
    await expect(page.locator("#myEventsCard")).toHaveCount(0);
    await expect(page.locator("#appPanel")).not.toContainText(/Crear un evento|Eventos que creaste|eventos que creaste/);
    await expect(page.locator('#appPanel [data-ne], #appPanel [data-org="new"]')).toHaveCount(0);
    await expect(page.locator("#m-newev")).toHaveCount(0);

    await page.goto("/#creador");
    await expect(page.locator("#orgCard")).toHaveCount(0);
    await expect(page).toHaveURL(/#miseventos$/);
    await expect(page.locator('[data-meview="mine"]')).toHaveAttribute("aria-selected", "true");
    await page.locator("#invTab").click(); // Invitaciones: solo cafés, sin eventos propios
    await expect(page.locator("#invitesCard")).not.toContainText(/Tus eventos aprobados|Invitar a mi red/);
    expect(api.log.some((r) => r.path.startsWith("/api/admin"))).toBe(false);
  });
}

test("admin: crea un evento completo, lo guarda como borrador, lo publica y los asistentes ven agenda, misiones y recinto", async ({ page }) => {
  const api = await installMockApi(page, { user: { accountRole: "admin" } });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await seedSession(page);
  await page.goto("/#miseventos");
  await waitSync(api);
  await expect.poll(async () => (await engineState(page)).accountRole).toBe("admin");

  await page.locator("#orgTab").click();
  await expect(card(page)).toContainText("Aún no has creado eventos");
  await card(page).locator('[data-org="new"]').first().click();

  // 1 · Detalles (con validaciones en español)
  const f1 = card(page).locator('[data-org-form="details"]');
  await f1.locator('[name="name"]').fill("Su");
  await f1.locator('button[type="submit"]').click();
  await expect(msg(page)).toHaveText("Escribe un nombre de al menos 3 caracteres.");
  await f1.locator('[name="name"]').fill("Summit de Datos del Pacífico 2027");
  await f1.locator('[name="city"]').selectOption("Cali");
  await f1.locator('[name="venueName"]').fill("Centro de Eventos Valle del Pacífico");
  await f1.locator('[name="description"]').fill("Dos días de casos reales de datos e IA para equipos de la región.");
  await f1.locator('[name="tags"]').fill("Datos, IA");
  await f1.locator('button[type="submit"]').click();
  await expect(msg(page)).toHaveText("Elige al menos una industria.");
  await f1.locator('[name="ind"][value="tech"]').check();
  await f1.locator('[name="sourceUrl"]').fill("javascript:alert(1)");
  await f1.locator('button[type="submit"]').click();
  await expect(msg(page)).toHaveText("El sitio web debe empezar por http:// o https://.");
  await f1.locator('[name="sourceUrl"]').fill("");
  await f1.locator('button[type="submit"]').click();
  await expect(card(page).locator(".org-step.is-cur")).toContainText("Días y agenda");
  const [ev] = [...api.admin.values()];
  expect(ev).toMatchObject({ name: "Summit de Datos del Pacífico 2027", city: "Cali", status: "draft", industries: ["tech"], tags: ["Datos", "IA"], sourceUrl: null });
  expect(ev.info.formato).toEqual(["Presencial"]);

  // 2 · Días y agenda general
  await card(page).locator('[data-org="dayAdd"]').click();
  await card(page).locator('[data-org="dayAdd"]').click();
  const days = card(page).locator('[name="day"]');
  await days.nth(0).fill("2027-05-10");
  await days.nth(1).fill("2027-05-11");
  await card(page).locator('[data-org="agAdd"]').click();
  await card(page).locator('[name="ag0"]').fill("08:00");
  await card(page).locator('[name="ag1"]').fill("Registro");
  await card(page).locator('[data-org-form="days"] button[type="submit"]').click();
  await expect(card(page).locator(".org-step.is-cur")).toContainText("Charlas");
  expect(ev.days).toEqual(["2027-05-10", "2027-05-11"]);
  expect(ev.dateLabel).toBe("10–11 may 2027");
  expect(ev.info.agenda).toEqual([["08:00", "Registro", ""]]);
  expect(ev.info.formato).toEqual(["Presencial", "2 días"]);

  // 3 · Charlas
  const fs = card(page).locator('[data-org-form="session"]');
  await fs.locator('[name="time"]').fill("10:00");
  await fs.locator('[name="kind"]').selectOption("Keynote");
  await fs.locator('[name="title"]').fill("Gobierno de datos en la práctica");
  await fs.locator('[name="room"]').fill("Auditorio");
  await fs.locator('[name="speaker"]').fill("Laura Gómez");
  await fs.locator('button[type="submit"]').click();
  await expect(msg(page)).toHaveText("Charla agregada: Gobierno de datos en la práctica");
  await expect(card(page).locator(".org-item-s")).toHaveCount(1);

  // 4 · Speakers
  await card(page).locator('[data-org="step"][data-v="3"]').first().click();
  const fsp = card(page).locator('[data-org-form="speaker"]');
  await fsp.locator('[name="name"]').fill("Laura Gómez");
  await fsp.locator('[name="role"]').fill("CDO");
  await fsp.locator('[name="org"]').fill("Datalab");
  await fsp.locator('[name="avatar"]').selectOption("mujer");
  await fsp.locator('button[type="submit"]').click();
  await expect(msg(page)).toHaveText("Speaker agregado: Laura Gómez");
  expect(ev.speakers[0]).toMatchObject({ name: "Laura Gómez", role: "CDO", org: "Datalab" });
  expect(ev.speakers[0].avatar.gender).toBe("mujer");

  // 5 · Misiones
  await card(page).locator('[data-org="step"][data-v="4"]').first().click();
  const fm = card(page).locator('[data-org-form="mission"]');
  await fm.locator('[name="xp"]').fill("9999");
  await fm.locator('[name="title"]').fill("Visita la feria de datos");
  await fm.locator('button[type="submit"]').click();
  await expect(msg(page)).toHaveText("La XP debe estar entre 10 y 500.");
  await fm.locator('[name="xp"]').fill("120");
  await fm.locator('[name="condition"]').fill("Escanea el tótem de la feria");
  await fm.locator('button[type="submit"]').click();
  await expect(msg(page)).toHaveText("Misión agregada: Visita la feria de datos");

  // 6 · Recinto 3D: plantilla de un evento del catálogo
  await card(page).locator('[data-org="step"][data-v="5"]').first().click();
  await card(page).locator('[data-org="venue"][data-v="and"]').click();
  await expect(card(page).locator('[data-org="venue"][data-v="and"]')).toHaveAttribute("aria-checked", "true");
  expect(ev.venue && ev.venue.z.length).toBeGreaterThan(0);

  // 7 · Vista previa y publicar
  await card(page).locator('[data-org="step"][data-v="6"]').first().click();
  await expect(card(page).locator(".org-check li.ok")).toHaveCount(6);
  await card(page).locator('[data-org="publish"]').click();
  await expect(msg(page)).toContainText("¡Publicado!");
  expect(ev.status).toBe("published");

  // QR de check-in firmado de cada charla (knet-backend#44): lo consulta el admin para imprimirlo
  const codes = await page.evaluate(async ([base, id]) => (await fetch(`${base}/api/admin/events/${id}/checkin-codes`)).json(), [MOCK_API, ev.id]);
  const tok = codes.sessions.find((x) => x.sessionCode === `${ev.id}:0:0`).token;
  expect(tok.startsWith(`knetc1.${ev.id}:0:0.`) && tok.split(".")[2].length === 43).toBe(true);

  // Ya publicado, una cuenta de asistente (la admin no se inscribe): lo ve en Explorar (hosted: sin URL oficial) y se inscribe
  await expect.poll(async () => ((await engineState(page)).apiEvents || []).map((e) => e.id)).toContain(ev.id);
  api.user.accountRole = "attendee";
  await page.reload();
  await expect.poll(async () => (await engineState(page)).accountRole).toBe("attendee");
  await page.goto("/#miseventos");
  await page.locator('[data-meview="explore"]').click();
  await expect(page.locator(`#ev-${ev.id}`)).toContainText("Summit de Datos del Pacífico 2027");
  await expect(page.locator(`#ev-${ev.id}`)).toContainText("Publicado en KNET");
  await page.locator(`#appPanel [data-act="evsave"][data-v="${ev.id}"]`).first().click();
  await expect.poll(() => api.registrations.has(ev.id)).toBe(true);

  // Agenda oficial con check-in del código del servidor
  await expect.poll(async () => ((await engineState(page)).apiEvents || []).find((e) => e.id === ev.id)?.sessions?.length).toBe(1);
  await page.evaluate((id) => { const A = JSON.parse(localStorage.getItem("knet-demo-v1")); A.sel = { ...(A.sel || {}), main: { ev: id, day: 0 } }; localStorage.setItem("knet-demo-v1", JSON.stringify(A)); }, ev.id);
  await page.reload();
  await page.goto("/#agenda");
  await expect.poll(() => errors).toEqual([]);
  const agenda = page.locator("#agendaCard");
  await expect(agenda).toContainText("Agenda oficial");
  await expect(agenda).toContainText("Gobierno de datos en la práctica");
  await expect(agenda).toContainText("Con Laura Gómez");
  await checkinByScan(page, agenda.locator(`[data-act="attend"][data-v="${ev.id}:0:0"]`), { qr: tok });
  await expect.poll(() => api.checkins.has(`${ev.id}:0:0`)).toBe(true);
  expect(api.lastCheckinToken).toBe(tok); // el token viaja a POST /api/me/checkins

  // Misión «presencial» del evento: el check-in firmado la cumple y se completa sola (knet-frontend#71), sin botón
  const code = ev.missions[0].code;
  await expect.poll(() => api.missions.get(code)).toBeTruthy();
  expect(api.opOrder.indexOf(`checkin:${ev.id}:0:0`)).toBeLessThan(api.opOrder.indexOf(`mission:${code}`));
  await page.goto("/#quests");
  const evm = page.locator("#eventMissions");
  await expect(evm).toContainText("Visita la feria de datos");
  await expect(evm).toContainText("+120 XP");
  await expect(evm).toContainText("Completada");
  await expect(evm.locator('[data-act="complete"]')).toHaveCount(0);
  expect(errors).toEqual([]);
});

test("un 403 de la API se explica con un mensaje claro y el panel desaparece", async ({ page }) => {
  const api = await installMockApi(page, { user: { accountRole: "admin" } });
  await seedSession(page);
  await page.goto("/#miseventos");
  await waitSync(api);
  await page.locator("#orgTab").click();
  await expect(card(page)).toBeVisible();
  api.user.accountRole = "attendee"; // el equipo de KNET le retiró el rol
  await card(page).locator('[data-org="new"]').first().click();
  const f1 = card(page).locator('[data-org-form="details"]');
  await f1.locator('[name="name"]').fill("Evento sin permiso");
  await f1.locator('[name="description"]').fill("Descripción suficientemente larga para pasar.");
  await f1.locator('[name="tags"]').fill("Datos");
  await f1.locator('[name="ind"][value="tech"]').check();
  await f1.locator('button[type="submit"]').click();
  await expect(page.locator(".toast").last()).toContainText("Solo la cuenta admin puede crear y gestionar eventos");
  await expect(page.locator("#orgTab")).toHaveCount(0);
  await expect(page.locator("#orgCard")).toHaveCount(0);
});

test("textos del panel en inglés", async ({ page }) => {
  const api = await installMockApi(page, { user: { accountRole: "admin" } });
  await seedSession(page);
  await page.addInitScript(() => localStorage.setItem("knet-lang", "en"));
  await page.goto("/#miseventos");
  await waitSync(api);
  await expect(page.locator("#orgTab")).toHaveText("Events dashboard");
  await page.locator("#orgTab").click();
  await card(page).locator('[data-org="new"]').first().click();
  await card(page).locator('[data-org-form="details"] button[type="submit"]').click();
  await expect(msg(page)).toHaveText("Enter a name of at least 3 characters.");
  await expect(card(page).locator(".org-step").first()).toContainText("Details");
});

test("admin: ve los eventos de todos los organizadores, edita el de otro y el catálogo queda en solo lectura", async ({ page }) => {
  const OTHER = { id: "o000000077", name: "Feria de IA de Medellín", city: "Medellín", description: "Evento de otra organizadora para la prueba del admin.",
    owner: { id: "99999999-0000-4000-8000-000000000077", name: "Laura Organizadora", email: "laura@knet.test" } };
  const api = await installMockApi(page, { user: { accountRole: "admin" }, adminEvents: [OTHER] });
  await seedSession(page);
  await page.goto("/#miseventos");
  await waitSync(api);
  await expect.poll(async () => (await engineState(page)).accountRole).toBe("admin");
  await page.locator("#orgTab").click();

  // «Mis eventos»: solo los suyos (ninguno). «Todos los eventos»: el de la otra organizadora y el del catálogo
  await expect(card(page).locator(".org-item")).toHaveCount(0);
  await card(page).locator('[data-org="scope"][data-v="all"]').click();
  await expect(card(page).locator(".pcard-t")).toHaveText("Todos los eventos");
  const other = card(page).locator(`[data-org-ev="${OTHER.id}"]`);
  await expect(other).toContainText("De Laura Organizadora");
  const cat = card(page).locator('[data-org-ev="and"]');
  await expect(cat).toContainText("Catálogo · solo lectura");
  await expect(cat.locator('[data-org="edit"], [data-org="del"]')).toHaveCount(0);
  expect(api.log.some((r) => r.path === "/api/admin/events" && r.method === "GET")).toBe(true);

  // Edita el evento de otra persona: aviso de admin y el cambio se guarda en su evento
  await other.locator('[data-org="edit"]').click();
  await expect(card(page).locator(".org-msg.is-admin")).toContainText("Estás editando como admin un evento de Laura Organizadora");
  const f1 = card(page).locator('[data-org-form="details"]');
  await f1.locator('[name="venueName"]').fill("Plaza Mayor");
  await f1.locator('[name="tags"]').fill("IA");
  await f1.locator('[name="ind"][value="tech"]').check();
  await f1.locator('button[type="submit"]').click();
  await expect(card(page).locator(".org-step.is-cur")).toContainText("Días y agenda");
  expect(api.admin.get(OTHER.id)).toMatchObject({ venueName: "Plaza Mayor", owner: { name: "Laura Organizadora" } });

  // Al volver sigue en «Todos los eventos»
  await card(page).locator('[data-org="back"]').click();
  await expect(card(page).locator('[data-org="scope"][data-v="all"]')).toHaveAttribute("aria-selected", "true");
  await expect(card(page).locator(`[data-org-ev="${OTHER.id}"]`)).toBeVisible();
});

test("admin: cuenta de gestión sin funciones de asistente (solo Mi cuenta y Panel de eventos)", async ({ page }) => {
  const api = await installMockApi(page, { user: { accountRole: "admin" } });
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await seedSession(page);
  await page.goto("/#red");
  await waitSync(api);
  await expect.poll(async () => (await engineState(page)).accountRole).toBe("admin");

  // Solo dos pestañas; una de asistente lleva al panel de eventos
  const tabs = page.locator("#appTabs .app-tab");
  await expect(tabs).toHaveCount(2);
  await expect(tabs.nth(0)).toContainText("Mi cuenta");
  await expect(tabs.nth(1)).toContainText("Panel de eventos");
  await expect(card(page)).toBeVisible();
  await expect(page.locator("#appPanel .th")).not.toContainText("XP");
  await expect(page.locator("#tourBtn")).toBeHidden();
  await expect(page.locator("#tourBtnM")).toBeHidden(); // tampoco el del panel en móvil
  await expect(page.locator("[data-meview]")).toHaveText(["Panel de eventos", "Recintos", "Catálogo publicado"]);

  // Catálogo publicado: se ven los eventos y su ficha, sin «Inscribirse»
  await page.locator('[data-meview="explore"]').click();
  await expect(page.locator('#appPanel [data-act="evinfo"]').first()).toBeVisible();
  await expect(page.locator('#appPanel [data-act="evsave"]')).toHaveCount(0);
  // knet-frontend#101: sin el bloque introductorio de afinidad; la primera tarjeta es ya el listado
  await expect(page.locator("#appPanel")).not.toContainText(/Después del Summit|Próximos eventos afines a tu perfil|Ordenados por afinidad/);
  await expect(page.locator("#appPanel .stack > .ev-grid:first-child")).toBeVisible();
  await page.locator('#appPanel [data-act="evinfo"]').first().click();
  await expect(page.locator("#m-event")).toBeVisible();
  await expect(page.locator('#m-event [data-eact="save"]')).toHaveCount(0);
  await page.keyboard.press("Escape");

  // Mi cuenta: datos mínimos y privacidad, sin permisos MCP ni grafo
  await tabs.nth(0).click();
  await expect(page.locator("#adminCard")).toContainText("Admin de KNET");
  // knet-frontend#98: tarjeta de gestión sin escudo; insignia en texto y hueco para la imagen (#99)
  await expect(page.locator("#sideMe .adm-pill")).toHaveText("Admin de KNET");
  await expect(page.locator("#sideMe .side-lvl, #appPanel .th-lvl")).toHaveCount(0);
  await expect(page.locator("#adminCard .adm-photo .me-av")).toBeVisible();
  // knet-frontend#100: sin «Ir al panel de eventos» en Mi cuenta; el panel sigue en la navegación principal
  await expect(page.locator('#adminCard [data-act="goto"]')).toHaveCount(0);
  await expect(page.locator("#adminCard")).not.toContainText("Ir al panel de eventos");
  await expect(page.locator("#appPanel [data-scope]")).toHaveCount(0);
  await expect(page.locator("#appPanel")).toContainText("Revocar y borrar mis datos");
  await expect(page.locator("#networkCard")).toHaveCount(0);

  // El panel de eventos se abre desde la navegación principal
  // (recuerda la última vista: «Catálogo publicado», abierta antes en esta prueba)
  await tabs.nth(1).click();
  await expect(page.locator("#adminCard")).toHaveCount(0);
  await expect(page.locator('[data-meview="explore"]')).toHaveAttribute("aria-selected", "true");
  await page.locator('[data-meview="creator"]').click();
  await expect(card(page)).toBeVisible();

  expect(errors).toEqual([]);
});
