import { test, expect } from "@playwright/test";
import { installMockApi, seedSession, engineState } from "./support/mock-api.js";

/* Experiencia 05 · AI Concierge: respuestas solo con datos reales (sin alucinaciones ni auto-correcciones entre
   turnos), historial por evento y botón «Nueva conversación» que borra la conversación en la UI, en la cuenta y
   tras recargar. */

const waitSync = (api, n = 1) => expect.poll(() => api.log.filter((r) => r.path === "/api/me/connections").length).toBeGreaterThanOrEqual(n);
const SELF = /te debo una correcci[oó]n|me equivoqu[eé]|respuesta anterior|respuestas anteriores|invent[eé]|disculpa|lo siento|perd[oó]n por/i;
// Lo que inventaba el Concierge local antes de este cambio
const INVENTED = [/a 30 m/, /Foyer Norte/, /12:45/, /Lounge B/, /Resumen del keynote/];
const QUESTIONS = ["¿Qué misión me conviene?", "¿Quién está en la sala de al lado?", "Recomiéndame un match", "¿Cuándo es mi próxima sesión?"];

async function askAndRead(page, q) {
  await page.fill("#chatIn", q);
  await page.press("#chatIn", "Enter");
  await expect(page.locator("#chatLog .msg-me").last()).toContainText(q);
  await expect(page.locator("#typing")).toHaveCount(0);
  await expect(page.locator("#chatIn")).toBeEnabled();
  const ans = page.locator("#chatLog .msg-ai").last();
  return { text: (await ans.locator(".bubble").innerText()).trim(), cites: await ans.locator("[data-act=agses]").evaluateAll((els) => els.map((e) => e.dataset.v)) };
}

test("Concierge local: las preguntas sugeridas responden con la agenda real, sin inventar ni contradecirse entre turnos", async ({ page }) => {
  const api = await installMockApi(page); // sin IA (503): responde el Concierge local del navegador
  await seedSession(page);
  await page.goto("/#concierge");
  await waitSync(api);
  for (const q of QUESTIONS) {
    const a = await askAndRead(page, q);
    const b = await askAndRead(page, q);
    expect(b.text, `«${q}» da lo mismo en dos turnos seguidos`).toBe(a.text);
    for (const re of INVENTED) expect(a.text, `«${q}» no inventa (${re})`).not.toMatch(re);
    expect(a.text).not.toMatch(SELF);
    // Toda sesión citada es una sesión real del evento activo (Andicom), con enlace a la agenda
    for (const code of a.cites) expect(code).toMatch(/^and:\d+:\d+$/);
  }
  // «sala de al lado»: lo programado en otras salas de la agenda real (con enlace a la sesión)
  const room = await askAndRead(page, "¿Quién está en la sala de al lado?");
  expect(room.text).toMatch(/Programado en las otras salas a esa hora|Tus sesiones de ese día son en/);
  expect(room.cites.length).toBeGreaterThan(0);
  expect(api.aiBodies).toHaveLength(0);
});

test("IA del servidor: el historial enviado es solo del evento activo, sin respuestas locales ni auto-correcciones", async ({ page }) => {
  const api = await installMockApi(page, {
    aiChat: (body) => ({ reply: /misi/i.test(body.message) ? "Te conviene «Conecta con 3 asistentes» (+150 XP)." : "Tu próxima sesión es a las 10:15." }),
  });
  await seedSession(page, { extra: { chat: [
    { who: "me", html: "¿Dónde almuerzo?", ev: "and", at: Date.now() - 9000 },
    { who: "ai", html: "El almuerzo es a las 12:45 en el Foyer Norte.", ev: "and", at: Date.now() - 8000 }, // local: no va a la IA
    { who: "me", html: "¿Y la sala?", ev: "and", at: Date.now() - 7000 },
    { who: "ai", html: "Te debo una corrección: inventé datos.", ev: "and", srv: true, at: Date.now() - 6000 }, // auto-corrección: no va
    { who: "me", html: "Pregunta de otro evento", ev: "mde", at: Date.now() - 5000 },
    { who: "ai", html: "Respuesta de otro evento", ev: "mde", srv: true, at: Date.now() - 4000 }, // otro evento: no va ni se ve
  ] } });
  await page.goto("/#concierge");
  await waitSync(api);
  await expect(page.locator("#chatLog")).not.toContainText("Pregunta de otro evento");

  await askAndRead(page, "¿Cuándo es mi próxima sesión?");
  const first = api.aiBodies[0];
  expect(first.eventId).toBe("and");
  expect(first.history).toEqual([]); // nada de lo anterior era historial válido
  const second = await askAndRead(page, "¿Qué misión me conviene?");
  expect(second.text).toContain("Conecta con 3 asistentes");
  expect(api.aiBodies[1].history).toEqual([
    { role: "user", content: "¿Cuándo es mi próxima sesión?" }, { role: "assistant", content: "Tu próxima sesión es a las 10:15." },
  ]);
  expect(JSON.stringify(api.aiBodies)).not.toMatch(/Foyer Norte|corrección|otro evento/);
});

test("«Nueva conversación»: confirma, borra la conversación del evento en la UI y en la cuenta, y sigue limpia tras recargar", async ({ page }) => {
  const at = (s) => new Date(Date.now() - s * 1000).toISOString();
  const api = await installMockApi(page, { chat: [
    { id: 1, role: "user", content: "¿Cuál es mi próxima sesión?", sources: [], eventId: "and", at: at(90) },
    { id: 2, role: "assistant", content: "Tu próxima sesión es a las 10:15.", sources: [], eventId: "and", at: at(80) },
    { id: 3, role: "user", content: "Pregunta de otro evento", sources: [], eventId: "mde", at: at(70) },
  ] });
  await seedSession(page);
  await page.goto("/#concierge");
  await waitSync(api);
  const log = page.locator("#chatLog"), clear = page.locator("#chatClear");
  await expect(log).toContainText("Tu próxima sesión es a las 10:15.");
  await expect(log).not.toContainText("Pregunta de otro evento"); // la conversación de otro evento no se mezcla
  await expect(clear).toBeEnabled();
  await expect(clear).toHaveText("Nueva conversación");

  await clear.click(); // 1.er clic: pide confirmar
  await expect(clear).toHaveText("¿Borrar historial? Confirmar");
  await expect(clear).toHaveClass(/is-armed/);
  await expect(log).toContainText("Tu próxima sesión es a las 10:15.");
  await clear.click(); // 2.º clic: borra
  await expect(log.locator(".msg-me")).toHaveCount(0);
  await expect(page.locator("#chatEmpty")).toBeVisible();
  await expect(clear).toBeDisabled();
  await expect(clear).toHaveText("Nueva conversación");
  await expect.poll(() => api.chatDeletes).toEqual(["and"]);
  expect(api.chat.map((m) => m.id)).toEqual([3]); // en la cuenta solo queda la de otro evento

  await page.reload();
  await waitSync(api);
  await expect(page.locator("#chatEmpty")).toBeVisible();
  await expect(page.locator("#chatLog .msg-me")).toHaveCount(0);
  await expect(page.locator("#chatClear")).toBeDisabled();
  expect((await engineState(page)).chat.filter((m) => m.ev === "and")).toEqual([]);

  // Se puede seguir preguntando en la conversación nueva
  await askAndRead(page, "¿Cuál es mi próxima sesión?");
  await expect(page.locator("#chatClear")).toBeEnabled();
});

test("«Nueva conversación» sin conexión: el borrado se recuerda y el sync no devuelve los mensajes viejos", async ({ page }) => {
  const at = (s) => new Date(Date.now() - s * 1000).toISOString();
  const api = await installMockApi(page, { chat: [
    { id: 1, role: "user", content: "Mensaje viejo", sources: [], eventId: "and", at: at(90) },
    { id: 2, role: "assistant", content: "Respuesta vieja", sources: [], eventId: "and", at: at(80) },
  ] });
  await seedSession(page);
  await page.goto("/#concierge");
  await waitSync(api);
  await expect(page.locator("#chatLog")).toContainText("Respuesta vieja");
  api.offline = true;
  await page.locator("#chatClear").click();
  await page.locator("#chatClear").click();
  await expect(page.locator("#chatEmpty")).toBeVisible();
  api.offline = false;
  await page.reload();
  await waitSync(api);
  await expect(page.locator("#chatLog")).not.toContainText("Respuesta vieja"); // A.chatCleared filtra lo anterior al borrado
  await expect.poll(() => api.chatDeletes).toContain("and"); // y el sync reintenta el DELETE pendiente
});

test("Concierge en inglés: botón y estado vacío traducidos", async ({ page }) => {
  const api = await installMockApi(page);
  await seedSession(page);
  await page.goto("/#concierge");
  await waitSync(api);
  await page.click("#langBtn");
  await page.click('#langMenu [data-lang="en"]');
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
  await expect(page.locator("#chatClear")).toHaveText("New conversation");
  await expect(page.locator("#chatEmpty")).toContainText("I only answer with real data");
});
