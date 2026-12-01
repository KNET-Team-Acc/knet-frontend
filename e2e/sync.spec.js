import { test, expect } from "@playwright/test";
import { checkinByScan } from "./support/camera.js";
import { installMockApi, seedSession, engineState, goOnline } from "./support/mock-api.js";

/** Espera a que termine el sync inicial (GET /api/me/connections es la última lectura) */
const waitSync = (api, n = 1) => expect.poll(() => api.log.filter((r) => r.path === "/api/me/connections").length).toBeGreaterThanOrEqual(n);

test("XP híbrida: una misión cumplida offline y confirmada online no suma dos veces", async ({ page }) => {
  const api = await installMockApi(page);
  await seedSession(page, { xp: 100, xpLocal: 100 });
  await page.goto("/#agenda");
  await waitSync(api);
  expect((await engineState(page)).xp).toBe(100); // 0 del servidor + 100 locales

  // Sin red: el check-in del Lab 1 (and:0:1) cumple «Haz check-in con el QR del Lab 1» (tech-m0) y la misión se completa sola
  api.offline = true;
  await checkinByScan(page, page.locator('#appPanel [data-act="attend"][data-v="and:0:1"]'));
  const code = "tech-m0";
  await expect.poll(async () => (await engineState(page)).done).toContain(code);
  let A = await engineState(page);
  const gained = A.xp - 100 - 40; // XP de la misión (sin los +40 del check-in)
  expect(gained).toBeGreaterThan(0);
  expect(A.xpLocal).toBe(100 + 40 + gained);
  // la misión queda en la cola DESPUÉS del check-in que la cumple
  expect(A.outbox.filter((o) => o.t !== "notifs").map((o) => `${o.t}:${o.id}`)).toEqual(["checkin:and:0:1", `mission:${code}`]);

  api.missionXp = gained; // el servidor usa el mismo catálogo de misiones que el frontend
  await goOnline(page, api);
  await expect.poll(async () => (await engineState(page)).outbox.length).toBe(0);
  await waitSync(api, 2);
  A = await engineState(page);
  expect(api.user.xp).toBe(40 + gained); // el servidor suma el check-in y la misión una vez
  expect(A.xpSynced).toContain(`mission:${code}`);
  expect(A.xpLocal).toBe(100);  // su XP pasó de local al servidor
  expect(A.xp).toBe(api.user.xp + A.xpLocal);  // A.xp = xpServidor + A.xpLocal

  // Otro sync completo no vuelve a restar ni a sumar
  const before = A.xp;
  await goOnline(page, api);
  await waitSync(api, 3);
  expect((await engineState(page)).xp).toBe(before);
  expect(api.log.filter((r) => r.path === `/api/me/missions/${encodeURIComponent(code)}/complete`)).toHaveLength(1);
});

test("offline: las acciones se encolan en A.outbox y se reenvían en orden, cada misión detrás de su evidencia", async ({ page }) => {
  const api = await installMockApi(page);
  await seedSession(page);
  await page.goto("/#agenda");
  await waitSync(api);

  api.offline = true;
  // Pregunta en el deep dive de MCP (and:0:1) → tech-m1; luego el check-in de esa sesión → tech-m0
  await page.locator('#appPanel [data-act="sesq"][data-v="and:0:1"]').click();
  await page.locator("#sqText").fill("¿Qué herramientas internas conectarían primero por MCP?");
  await page.locator("#m-sesq [data-sqsend]").click();
  await expect.poll(async () => (await engineState(page)).done).toContain("tech-m1");
  await page.locator("#m-sesq [data-close]").first().click();
  const ses = await checkinByScan(page, page.locator('#appPanel [data-act="attend"][data-v="and:0:1"]'));
  await expect.poll(async () => (await engineState(page)).done).toContain("tech-m0");

  // (sin red, las notificaciones de esas acciones también esperan en la cola: operación «notifs», knet-backend#19)
  const ops = (await engineState(page)).outbox.filter((o) => o.t !== "notifs").map((o) => `${o.t}:${o.id}`);
  expect(ops.map((o) => o.replace(/\|\d+$/, ""))).toEqual(["question:and:0:1", "mission:tech-m1", `checkin:${ses}`, "mission:tech-m0"]);

  const start = api.log.length;
  await goOnline(page, api);
  await expect.poll(async () => (await engineState(page)).outbox.length).toBe(0);
  const sent = api.log.slice(start).filter((r) => r.method === "POST" && /missions|checkins|questions/.test(r.path)).map((r) => r.path);
  expect(sent).toEqual(["/api/me/questions", "/api/me/missions/tech-m1/complete", "/api/me/checkins", "/api/me/missions/tech-m0/complete"]);
  expect([...api.missions.keys()].sort()).toEqual(["tech-m0", "tech-m1"]); // el servidor ve la evidencia: ninguna 422
});
