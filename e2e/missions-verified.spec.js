import { test, expect } from "@playwright/test";
import { installMockApi, seedSession, engineState, goOnline, peerConnection, peerKey } from "./support/mock-api.js";
import { checkinByScan } from "./support/camera.js";
import { goTab } from "./support/ui.js";

/**
 * Misiones verificables (knet-frontend#71): ninguna misión se completa con un clic. «Ir» lleva a la acción real
 * (check-in, pregunta en la sesión, calificación, café, conexión), la misión se completa sola cuando la evidencia
 * existe y el servidor (mock con la misma evaluación que el backend) responde 422 mission_unmet si no la ve.
 */
const waitSync = (api, n = 1) => expect.poll(() => api.log.filter((r) => r.path === "/api/me/connections").length).toBeGreaterThanOrEqual(n);
const quests = (page) => page.locator('#appPanel [data-react-tab="quests"]');
const PEER = "Diego R.";

test("«Ir» lleva a la acción: check-in del Lab 1 y pregunta en el keynote completan sus misiones, una sola vez", async ({ page }) => {
  const api = await installMockApi(page);
  await seedSession(page);
  await page.goto("/#quests");
  await waitSync(api);

  // Todas las misiones pendientes con «Ir»; ninguna con «Completar»
  await expect(quests(page).locator('[data-act="complete"]')).toHaveCount(0);
  for (const code of ["tech-m0", "tech-m1", "tech-m2", "c7", "c1", "c3", "c6"]) await expect(quests(page).locator(`[data-act="mgo"][data-v="${code}"]`)).toHaveCount(1);
  await expect(quests(page)).not.toContainText("tótem");

  // tech-m0: «Ir» abre la Agenda en la sesión del Lab 1; un QR de otra sesión no la cumple
  await quests(page).locator('[data-act="mgo"][data-v="tech-m0"]').click();
  const lab1 = page.locator('#appPanel .agenda-item[data-ses="and:0:1"]');
  await expect(lab1).toBeVisible();
  await checkinByScan(page, page.locator('#appPanel [data-act="attend"][data-v="and:0:2"]'));
  await page.waitForTimeout(400);
  expect((await engineState(page)).done).not.toContain("tech-m0");
  expect(api.missionCalls).toEqual([]);
  await checkinByScan(page, lab1.locator('[data-act="attend"]'));
  await expect.poll(() => api.missions.has("tech-m0")).toBe(true);
  expect(api.opOrder.indexOf("checkin:and:0:1")).toBeLessThan(api.opOrder.indexOf("mission:tech-m0"));

  // c1: «Ir» abre el modal de pregunta en el keynote (and:0:0); un texto corto no se envía
  await page.goto("/#quests");
  await quests(page).locator('[data-act="mgo"][data-v="c1"]').click();
  await expect(page.locator("#m-sesq")).toBeVisible();
  await expect(page.locator("#m-sesq")).toContainText("Agentes autónomos en producción");
  await page.locator("#sqText").fill("?");
  await page.locator("#m-sesq [data-sqsend]").click();
  await expect(page.locator("#sqErr")).toBeVisible();
  expect(api.questions).toHaveLength(0);
  await page.locator("#sqText").fill("¿Qué métricas usan para dar de alta un agente en producción?");
  await page.locator("#m-sesq [data-sqsend]").click();
  await expect.poll(() => api.missions.has("c1")).toBe(true);
  expect(api.questions.map((q) => q.sessionCode)).toEqual(["and:0:0"]);
  await expect(page.locator("#sqList")).toContainText("¿Qué métricas usan");
  await page.locator("#m-sesq [data-close]").first().click();
  // El botón de la sesión cuenta tus preguntas
  await expect(page.locator('#appPanel [data-act="sesq"][data-v="and:0:0"]')).toContainText("Tus preguntas · 1");

  // Otra pregunta y otro sync no vuelven a completar ni a sumar
  const xp = api.user.xp;
  await page.locator('#appPanel [data-act="sesq"][data-v="and:0:0"]').click();
  await page.locator("#sqText").fill("¿Y cómo manejan los permisos de las herramientas?");
  await page.locator("#m-sesq [data-sqsend]").click();
  await expect.poll(() => api.questions.length).toBe(2);
  await goOnline(page, api);
  await waitSync(api, 2);
  expect(api.missionCalls.filter((c) => c === "c1")).toHaveLength(1);
  expect(api.user.xp).toBe(xp);
  const A = await engineState(page);
  expect(A.done.filter((c) => c === "c1")).toHaveLength(1);
  expect(A.xp).toBe(api.user.xp + A.xpLocal);
});

test("el servidor no ve la evidencia (422 mission_unmet): la misión y su XP local se deshacen y no se reintenta sola", async ({ page }) => {
  const api = await installMockApi(page);
  // Este navegador cree que el check-in del Lab 1 ya está en el servidor, pero el servidor no lo tiene
  await seedSession(page, { extra: { attended: ["and:0:1"], xpSynced: ["checkin:and:0:1"] } });
  await page.goto("/#quests");
  await waitSync(api);
  await expect.poll(() => api.missionCalls).toContain("tech-m0");
  await expect(page.locator(".toast").filter({ hasText: "Misión sin completar" })).toBeVisible();
  let A = await engineState(page);
  expect(A.done).not.toContain("tech-m0");
  expect(A.xp).toBe(100); // solo la XP local sembrada
  expect(A.mRej).toHaveProperty("tech-m0");
  expect(api.missions.has("tech-m0")).toBe(false);
  await expect(quests(page).locator('[data-act="mgo"][data-v="tech-m0"]')).toHaveCount(1);

  // Otro sync no la vuelve a completar en bucle
  await goOnline(page, api);
  await waitSync(api, 2);
  await page.waitForTimeout(300);
  expect(api.missionCalls.filter((c) => c === "tech-m0")).toHaveLength(1);
  A = await engineState(page);
  expect(A.done).not.toContain("tech-m0");
});

test("café: «Ir» lleva a Mi red y la misión se completa cuando la otra persona acepta el café", async ({ page }) => {
  const api = await installMockApi(page, { connections: [peerConnection(7, PEER)] });
  const key = peerKey(peerConnection(7, PEER));
  await seedSession(page, { extra: { connections: [PEER], xpSynced: [`conn:${PEER}`] } });
  await page.goto("/#quests");
  await waitSync(api);
  await expect.poll(async () => (await engineState(page)).qrConn.find((q) => q.name === PEER)?.userId).toBeTruthy();

  await quests(page).locator('[data-act="mgo"][data-v="tech-m2"]').click();
  await expect(page.locator("#connsCard")).toBeVisible();
  await page.locator(`#connsCard [data-cmsg="${key}"]`).click();
  await page.locator('#m-dm [data-dmcof="propose"]').click();
  await expect.poll(() => api.coffees[0]?.status).toBe("proposed");
  await page.waitForTimeout(300);
  expect((await engineState(page)).done).not.toContain("tech-m2"); // propuesto no basta

  api.coffees[0].status = "accepted"; api.user.xp += 50;
  await goOnline(page, api);
  await expect.poll(() => api.missions.has("tech-m2")).toBe(true);
  expect((await engineState(page)).done).toContain("tech-m2");
});

test("sin cuenta en línea, la pregunta y su misión esperan en la cola y llegan en orden", async ({ page }) => {
  const api = await installMockApi(page);
  await seedSession(page);
  await page.goto("/#agenda");
  await waitSync(api);
  api.offline = true;
  await goTab(page, "agenda");
  await page.locator('#appPanel [data-act="sesq"][data-v="and:0:0"]').click();
  await page.locator("#sqText").fill("¿Cuál fue el primer agente que pusieron en producción?");
  await page.locator("#m-sesq [data-sqsend]").click();
  await expect(page.locator("#sqList")).toContainText("Pendiente de enviar");
  await expect.poll(async () => (await engineState(page)).outbox.filter((o) => o.t !== "notifs").map((o) => o.t)).toEqual(["question", "mission"]);
  await page.locator("#m-sesq [data-close]").first().click();
  await goOnline(page, api);
  await expect.poll(async () => (await engineState(page)).outbox.length).toBe(0);
  expect(api.opOrder).toEqual(["question:and:0:0", "mission:c1"]);
  await expect.poll(async () => Object.values((await engineState(page)).questions)[0][0].sv).toBe("1");
});
