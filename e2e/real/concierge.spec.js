import { test, expect } from "@playwright/test";
import { signUpViaUi, goTab, dismissOverlays } from "../support/ui.js";
import { deleteTestAccount } from "../support/real-cleanup.js";

/**
 * AI Concierge contra knet-backend real: «Nueva conversación» borra en el servidor solo la conversación del evento
 * activo (DELETE /api/me/concierge?eventId=) y el chat sigue limpio tras recargar. En CI no hay AI_API_KEY: responde
 * el Concierge local, que solo usa datos reales de la agenda.
 */
const API = process.env.E2E_API_URL || "http://localhost:4000";
const token = (page) => page.evaluate(() => JSON.parse(localStorage.getItem("knet-auth") || "null")?.accessToken);
const call = async (page, method, path, body) => {
  const r = await fetch(API + path, { method, headers: { Authorization: `Bearer ${await token(page)}`, "Content-Type": "application/json" }, body: body ? JSON.stringify(body) : undefined });
  return { status: r.status, json: await r.json().catch(() => null) };
};
const engine = (page) => page.evaluate(() => JSON.parse(localStorage.getItem("knet-demo-v1") || "null"));

let created = null;
test.afterEach(async () => { await deleteTestAccount(API, created); created = null; });

test("cuenta real: «Nueva conversación» borra la conversación del evento en la UI y en el servidor", async ({ page }) => {
  await page.addInitScript(() => localStorage.setItem("knet-storage-pref", JSON.stringify({ preferencias: false })));
  await page.goto("/");
  created = await signUpViaUi(page, { name: "E2E Concierge" });
  await expect.poll(async () => (await engine(page)).apiLinked).toBe(true);

  // Un mensaje sin evento en la cuenta (otra conversación): no debe borrarse. 409 = el navegador ya subió su chat
  // local (también sin evento) al vincular la cuenta
  const imp = await call(page, "POST", "/api/me/concierge", { messages: [{ role: "user", content: "zz conversación sin evento" }] });
  expect([201, 409]).toContain(imp.status);

  await goTab(page, "concierge");
  await dismissOverlays(page, 500);
  const clear = page.locator("#chatClear");
  await page.fill("#chatIn", "¿Cuándo es mi próxima sesión?");
  await page.press("#chatIn", "Enter");
  await expect(page.locator("#typing")).toHaveCount(0);
  const answer = (await page.locator("#chatLog .msg-ai").last().innerText());
  expect(answer).not.toMatch(/te debo una correcci[oó]n|me equivoqu[eé]|invent[eé]|disculpa/i);
  await expect(clear).toBeEnabled();

  const ev = (await engine(page)).chat.at(-1).ev;
  const del = page.waitForResponse((r) => r.url().includes("/api/me/concierge") && r.request().method() === "DELETE");
  await clear.click();
  await clear.click();
  const res = await del;
  expect(res.status()).toBe(200);
  expect(new URL(res.url()).searchParams.get("eventId")).toBe(ev ?? "");
  await expect(page.locator("#chatEmpty")).toBeVisible();
  await expect(clear).toBeDisabled();

  const q = ev ? `?eventId=${encodeURIComponent(ev)}` : "?eventId=";
  expect((await call(page, "GET", `/api/me/concierge${q}`)).json.messages).toEqual([]);
  if (ev) expect((await call(page, "GET", "/api/me/concierge?eventId=")).json.messages.length).toBeGreaterThan(0); // la otra conversación sigue

  await page.reload();
  await goTab(page, "concierge");
  await expect(page.locator("#chatEmpty")).toBeVisible();
  await expect(page.locator("#chatClear")).toBeDisabled();
});
