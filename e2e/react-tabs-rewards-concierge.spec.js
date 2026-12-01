import { test, expect } from "@playwright/test";
import { installMockApi, seedSession, engineState } from "./support/mock-api.js";

/* «Recompensas» y «AI Concierge» como componentes React (knet-frontend#54). El motor publica la vista y sigue
   atendiendo las acciones (data-act) y el envío del chat por delegación en #appPanel. */
const waitSync = (api) => expect.poll(() => api.log.filter((r) => r.path === "/api/me/connections").length).toBeGreaterThanOrEqual(1);
const tab = (page, id) => page.locator(`#appPanel [data-react-tab="${id}"]`);

test("Recompensas (React): estados por XP, reclamar, equipar y quitar un marco", async ({ page }) => {
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const api = await installMockApi(page, { user: { xp: 650 } });
  await seedSession(page, { xp: 650, xpLocal: 0 });
  await page.goto("/#recompensas");
  await waitSync(api);
  const t = tab(page, "recompensas");
  await expect(t.locator("#rewardsCard")).toBeVisible();
  await expect(page.locator("#engineTab")).toBeEmpty();
  await expect(t.locator(".th-t")).toBeVisible();
  await expect(t.locator(".pcard-h .chip")).toHaveText("0/10 reclamados");

  const neon = t.locator('.rw:has([data-v="neon"])'), vip = t.locator('.rw:has(.rw-name:text-is("Marco VIP Speaker"))');
  await expect(neon).toHaveClass(/ready/);
  await expect(vip).toHaveClass(/locked/);
  await expect(vip).toHaveAttribute("aria-label", "Marco VIP Speaker: te faltan 350 XP");
  await expect(vip.locator(".rw-tip")).toContainText("Te faltan 350 XP. Completa misiones");
  await expect(vip.locator("button")).toBeDisabled();
  await expect(t.locator("#rwMore .rw")).toHaveCount(7); // 3 peinados + 4 accesorios, siempre visibles

  await neon.locator('[data-act="frameclaim"]').click();
  await expect(neon).toHaveClass(/got/);
  await expect(neon).toHaveClass(/\bon\b/);
  await expect(neon.locator(".rw-meta")).toHaveText("Equipado");
  await expect(t.locator(".pcard-h .chip")).toHaveText("1/10 reclamados");
  await expect.poll(() => api.rewards).toContainEqual({ kind: "frame", id: "neon" });
  expect((await engineState(page)).frame).toBe("neon");

  await neon.locator('[data-act="frameoff"]').click();
  await expect(neon.locator(".rw-meta")).toHaveText("Reclamado");
  await expect(neon.locator('[data-act="frameon"]')).toHaveText("Equipar");
  expect((await engineState(page)).frame).toBeNull();
  expect(errors).toEqual([]);
});

test("Concierge (React): pregunta, «escribiendo…» con el formulario bloqueado, respuesta y sesiones citadas", async ({ page }) => {
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const api = await installMockApi(page); // la IA del servidor responde 503: contesta el Concierge local
  await seedSession(page);
  await page.goto("/#concierge");
  await waitSync(api);
  const t = tab(page, "concierge");
  await expect(t.locator("#chatLog")).toBeVisible();
  await expect(page.locator("#engineTab")).toBeEmpty();
  await expect(t.locator("#chatPills .pill-btn").first()).toBeVisible();
  const before = (await engineState(page)).chat.length;

  await page.fill("#chatIn", "¿Cuál es mi próxima sesión?");
  await page.press("#chatIn", "Enter");
  await expect(t.locator("#chatLog .msg-me").last()).toContainText("¿Cuál es mi próxima sesión?");
  await expect(page.locator("#typing")).toBeVisible();
  await expect(page.locator("#chatIn")).toBeDisabled();
  await expect(page.locator("#chatPills .pill-btn").first()).toBeDisabled();

  await expect(page.locator("#typing")).toHaveCount(0);
  const answer = t.locator("#chatLog .msg-ai").last();
  await expect(answer).toContainText("Tu próxima sesión");
  await expect(page.locator("#chatIn")).toBeEnabled();
  await expect(page.locator("#chatIn")).toBeFocused(); // vuelve al campo para seguir preguntando
  expect((await engineState(page)).chat.length).toBe(before + 2);
  // El último mensaje queda a la vista
  await expect.poll(() => t.locator("#chatLog").evaluate((el) => el.scrollHeight - el.clientHeight - el.scrollTop)).toBeLessThanOrEqual(2);

  // La sesión citada lleva a la agenda
  const cite = answer.locator(".cite-row").first();
  await expect(cite).toBeVisible();
  await cite.click();
  await expect(page).toHaveURL(/#agenda$/);
  expect(errors).toEqual([]);
});

test("Concierge (React): una sugerencia se pregunta con un clic y el chat sobrevive a recargar", async ({ page }) => {
  const api = await installMockApi(page);
  await seedSession(page);
  await page.goto("/#concierge");
  await waitSync(api);
  const pill = page.locator("#chatPills .pill-btn").first(), label = await pill.textContent();
  await pill.click();
  await expect(page.locator("#chatLog .msg-me").last()).toContainText(label.trim());
  await expect(page.locator("#typing")).toHaveCount(0);
  const n = await page.locator("#chatLog .msg").count();
  await page.reload();
  await expect(page.locator("#chatLog .msg")).toHaveCount(n);
});

/* knet-frontend#72: el usuario sale con su cara (foto › avatar › iniciales) y el Concierge con su personaje */
const AVATAR = { gender: "mujer", skin: 2, hair: "bob", hairColor: 1, outfit: 0, acc: "credencial", beard: false };
// JPEG de 1×1 (el motor solo acepta fotos locales WebP o JPEG: PHOTO_DATA)
const PHOTO = "data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/2wBDAAEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQEBAQH/wAALCAABAAEBAREA/8QAFAABAAAAAAAAAAAAAAAAAAAACf/EABQQAQAAAAAAAAAAAAAAAAAAAAD/2gAIAQEAAD8AKp//2Q==";
for (const [kind, extra, check] of [
  ["foto", { avatar: AVATAR, photoLocal: PHOTO }, async (av) => { await expect(av.locator("img.me-photo")).toHaveAttribute("src", PHOTO); }],
  ["avatar", { avatar: AVATAR }, async (av) => { await expect(av.locator("svg.av-svg")).toBeVisible(); await expect(av.locator("img")).toHaveCount(0); }],
  ["iniciales", {}, async (av) => { await expect(av.locator(".team-avatar")).toHaveText("PP"); }],
]) {
  test(`Concierge: el mensaje del usuario lleva su ${kind} y el del Concierge su personaje`, async ({ page }) => {
    const api = await installMockApi(page);
    await seedSession(page, { extra });
    await page.goto("/#concierge");
    await waitSync(api);
    await page.locator("#chatIn").fill("¿Cuál es mi próxima sesión?");
    await page.locator("#chatForm button[type=submit]").click();
    const me = page.locator("#chatLog .msg-me").last();
    await expect(me).toContainText("¿Cuál es mi próxima sesión?");
    await check(me.locator(".msg-av-me"));
    await expect(me.locator(".msg-av-me")).toHaveAttribute("aria-hidden", "true");
    await expect(page.locator("#chatLog .msg-ai").last().locator(".msg-av-bot svg.kbot")).toBeVisible();
    await expect(page.locator("#typing")).toHaveCount(0);
    await expect(page.locator("#chatLog .msg-ai .msg-av-bot svg.kbot")).not.toHaveCount(0);
  });
}
