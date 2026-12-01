import { test, expect } from "@playwright/test";
import { installMockApi, seedSession, peerConnection } from "./support/mock-api.js";

/**
 * knet-frontend#70: sin porcentajes quemados. La afinidad con personas, misiones y eventos sale de una fórmula
 * determinística con los datos reales (src/lib/engine/affinity.js); el avance de las misiones grupales es
 * miembros que completaron / objetivo; «Mejor conexión para esta misión» muestra la cara de la persona.
 */
const waitSync = (api) => expect.poll(() => api.log.filter((r) => r.path === "/api/me/connections").length).toBeGreaterThanOrEqual(1);
const quests = (page) => page.locator('#appPanel [data-react-tab="quests"]');
const profile = (interests) => ({ name: "Paola Prueba", role: "Gerente de Producto", company: "Acme", seniority: "Gerencia", interests, location: "Bogotá",
  src: { name: "manual", role: "manual", company: "manual", ind: "manual", seniority: "manual", interests: "manual", location: "manual" } });
// Contactos del catálogo con la MISMA afinidad fija del servidor (88): el frontend ya no la usa
const contact = (id, name, interests, extra = {}) => ({ id, userId: null, name, initials: name.slice(0, 2).toUpperCase(), headline: "Analista · Fintech", industry: "tech",
  affinity: 88, matchReason: "Comparte temas contigo", interests, likes: [], goal: "", ...extra });
const CONTACTS = [
  contact(1, "Laura M.", ["Agentes de IA", "MCP", "RAG"], { headline: "CTO · Fintech", goal: "Escalar Agentes de IA" }),
  contact(2, "Tomás G.", ["Open Finance", "Riesgo crediticio"]),
  contact(3, "Sara P.", ["Datos"]),
];

/* Recorre las sugerencias de una misión con «Otra sugerencia» hasta volver a la primera y devuelve
   { order: [nombres en orden], aff: { nombre: afinidad } } */
async function missionAffs(page, index) {
  const item = quests(page).locator("#groupCard .gm2").nth(index), order = [], aff = {};
  for (let i = 0; i < 8; i++) {
    const name = (await item.locator(".gm-name > span").first().innerText()).trim();
    if (order.includes(name)) break;
    order.push(name);
    aff[name] = Number(await item.locator(".gm-name .gf-aff").getAttribute("data-aff"));
    await item.locator('[data-gm="next"]').click();
  }
  return { order, aff };
}

async function openQuests(page, interests) {
  const api = await installMockApi(page, { contacts: CONTACTS, user: { interests } }); // con cuenta manda el perfil del servidor
  await seedSession(page, { extra: { profile: profile(interests) } });
  await page.goto("/#quests");
  await waitSync(api);
  await expect(quests(page).locator("#groupCard .gm2").first()).toBeVisible();
}

test("Misiones grupales: la afinidad de cada sugerencia varía por persona, por misión y por tu perfil (no hay valores fijos)", async ({ page, browser }) => {
  await openQuests(page, ["Agentes de IA", "MCP"]);
  const r1 = await missionAffs(page, 0), g1 = r1.aff, g3 = (await missionAffs(page, 2)).aff;
  expect([...r1.order].sort()).toEqual(["Laura M.", "Sara P.", "Tomás G."]);
  // Sin conexiones, las sugerencias van de la más a la menos afín para la misión
  const sorted = r1.order.map((n) => g1[n]);
  expect(sorted).toEqual([...sorted].sort((x, y) => y - x));
  expect(r1.order[0]).toBe("Laura M.");
  // Distintas entre sí (ninguna repite el 88 del catálogo ni el 70 de antes) y acordes a los datos
  expect(new Set(Object.values(g1)).size).toBe(3);
  expect(Object.values(g1)).not.toContain(70);
  expect(g1["Laura M."]).toBeGreaterThan(g1["Tomás G."]);
  // La misma persona no tiene el mismo porcentaje en otra misión (temas distintos)
  expect(g1["Laura M."]).not.toBe(g3["Laura M."]);
  // Otra persona (perfil de banca): los mismos contactos, otros porcentajes y otro orden
  const ctx = await browser.newContext(), other = await ctx.newPage();
  await openQuests(other, ["Open Finance", "Riesgo crediticio"]);
  const b1 = (await missionAffs(other, 0)).aff;
  expect(b1["Tomás G."]).toBeGreaterThan(b1["Laura M."]);
  expect(b1["Tomás G."]).not.toBe(g1["Tomás G."]);
  await ctx.close();
});

test("«Mejor conexión para esta misión»: cada sugerencia muestra su foto, su avatar o sus iniciales", async ({ page }) => {
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const AV = { gender: "mujer", skin: 1, hair: "largo", hairColor: 1, outfit: 0, acc: "gafas", beard: false };
  const uid = (n) => `dddddddd-0000-4000-8000-00000000000${n}`;
  const conns = [
    peerConnection(61, "Ana Foto", uid(1), { face: { photoUrl: `/api/users/${uid(1)}/photo?v=1700000000000`, avatar: AV } }),
    peerConnection(62, "Bruno Avatar", uid(2), { face: { photoUrl: null, avatar: AV } }),
    peerConnection(63, "Carla Nada", uid(3), { face: { photoUrl: null, avatar: null } }),
  ];
  const api = await installMockApi(page, { connections: conns });
  await seedSession(page, { extra: { connections: [] } });
  await page.goto("/#quests");
  await waitSync(api);
  const item = quests(page).locator("#groupCard .gm2").first();
  await expect(item.locator(".gm-k")).toHaveText("Mejor conexión para esta misión");
  const seen = new Set();
  for (let i = 0; i < 3; i++) {
    const name = (await item.locator(".gm-name > span").first().innerText()).trim(), av = item.locator(".gm-p .gf-av");
    seen.add(name);
    await expect(av).toHaveAttribute("data-avprof", /^u:/);
    if (name === "Ana Foto") { await expect(av.locator("img.peer-photo")).toHaveAttribute("src", /\/api\/users\/.+\/photo/); await expect(av).toHaveClass(/has-photo/); }
    else if (name === "Bruno Avatar") { await expect(av.locator("svg")).toBeVisible(); await expect(av).toHaveClass(/has-avatar/); }
    else { await expect(av).toHaveText("CN"); await expect(av.locator("img, svg")).toHaveCount(0); }
    await item.locator('[data-gm="next"]').click();
  }
  expect([...seen].sort()).toEqual(["Ana Foto", "Bruno Avatar", "Carla Nada"]);
  // El avatar abre el perfil de la persona
  await item.locator(".gm-p .gf-av").click();
  await expect(page.locator("#m-person")).toBeVisible();
  expect(errors).toEqual([]);
});

test("Eventos: cada evento muestra una afinidad distinta que depende de tu perfil", async ({ page, browser }) => {
  const scores = async (p, interests) => {
    const api = await installMockApi(p, { user: { interests } });
    await seedSession(p, { extra: { profile: profile(interests) } });
    await p.goto("/#miseventos");
    await waitSync(api);
    await p.locator('#appPanel [data-meview="explore"]').click();
    const cards = p.locator("#appPanel .ev-card");
    await expect(cards.first()).toBeVisible();
    const out = {};
    for (const card of await cards.all()) out[await card.getAttribute("data-ev")] = Number((await card.locator(".ev-score span").first().innerText()).replace("%", ""));
    return out;
  };
  const a = await scores(page, ["Agentes de IA", "MCP", "RAG"]);
  const vals = Object.values(a);
  expect(vals.length).toBeGreaterThan(1);
  expect(new Set(vals).size).toBe(vals.length); // sin porcentajes repetidos
  vals.forEach((v) => { expect(v).toBeGreaterThan(0); expect(v).toBeLessThanOrEqual(100); });
  // La ficha del evento coincide con su tarjeta
  const [id, score] = Object.entries(a)[0];
  await page.locator(`#ev-${id} .ev-banner[data-act="evinfo"]`).click();
  await expect(page.locator("#evBody .evm-facts")).toContainText(`${score}%`);

  const ctx = await browser.newContext(), other = await ctx.newPage();
  const b = await scores(other, ["Open Finance", "Transición energética"]);
  await ctx.close();
  expect(Object.keys(b).sort()).toEqual(Object.keys(a).sort());
  expect(Object.keys(a).some((k) => a[k] !== b[k])).toBe(true);
});
