import { test, expect } from "@playwright/test";
import { installMockApi, seedSession, engineState, catalogConnection, peerConnection, peerKey, MOCK_API } from "./support/mock-api.js";

/* «Mi red» como componente React (knet-frontend#54). El grafo y la credencial QR siguen siendo islas del motor que React
   recrea en cada publicación; el resto (conexiones, matches, directorio) lo pinta React. */
const MATCH = "Laura M.", MK = "c:1";
const contact = () => ({ id: 1, userId: null, name: MATCH, initials: "LA", headline: "CTO · Fintech", industry: "tech", affinity: 88,
  matchReason: "Comparte Datos contigo", interests: ["Datos"], likes: [], goal: "Escalar IA" });
const waitSync = (api) => expect.poll(() => api.log.filter((r) => r.path === "/api/me/connections").length).toBeGreaterThanOrEqual(1);

test("Mi red (React): islas del motor vivas tras repintar y remover una conexión con confirmación", async ({ page }) => {
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const api = await installMockApi(page, { contacts: [contact()], connections: [catalogConnection(3, MATCH, "accepted", { contactId: 1 })] });
  await seedSession(page, { extra: { connections: [MATCH], xpSynced: [`conn:${MATCH}`] } });
  await page.goto("/#red");
  await waitSync(api);
  const t = page.locator('#appPanel [data-react-tab="red"]');
  await expect(t).toBeVisible();
  await expect(page.locator("#engineTab")).toBeEmpty();
  await expect(t.locator('.th-act[data-act^="qr"]')).toHaveText("Escanear credencial");
  await expect(t.locator("#qrCard #myQr svg")).toBeVisible();
  await expect(t.locator("#connsCard .cc")).toHaveCount(1);
  await expect(t.locator("#connsCard .pcard-t")).toHaveText("Mis conexiones (1)");

  // Remover: pide confirmación (el foco va a «Sí, remover»), se puede cancelar y luego confirmar
  await t.locator(`#connsCard [data-crm="${MK}"]`).click();
  await expect(t.locator("#connsCard .cc.ask .conn-q")).toHaveText("¿Remover a Laura?");
  await expect(t.locator(`#connsCard [data-cyes="${MK}"]`)).toBeFocused();
  await t.locator("#connsCard [data-cno]").click();
  await expect(t.locator("#connsCard .cc.ask")).toHaveCount(0);
  // Tras varios repintados, el grafo y la credencial siguen funcionando (el motor los vuelve a arrancar)
  await expect(t.locator("#netGraph")).toBeVisible();
  await expect.poll(() => t.locator("#netGraph").evaluate((c) => c.width)).toBeGreaterThan(0);
  await expect(t.locator("#qrCard #myQr svg")).toBeVisible();

  await t.locator(`#connsCard [data-crm="${MK}"]`).click();
  await t.locator(`#connsCard [data-cyes="${MK}"]`).click();
  await expect(t.locator("#connsCard .pcard-t")).toHaveText("Mis conexiones (0)");
  await expect(t.locator("#connsCard [data-cgo]")).toBeVisible();
  expect((await engineState(page)).connections).not.toContain(MK);
  expect(errors).toEqual([]);
});

test("Mi red (React): el atajo de un match abre su perfil y «Ver matches sugeridos» lleva a la sección", async ({ page }) => {
  const api = await installMockApi(page, { contacts: [contact()] });
  await seedSession(page);
  await page.goto("/#red");
  await waitSync(api);
  const t = page.locator('#appPanel [data-react-tab="red"]');
  await expect(t.locator(`#matchesCard .rm [data-avprof="${MK}"]`)).toBeVisible();
  await t.locator(`.red-chips [data-v="${MK}"]`).click();
  await expect(page.locator("#m-person")).toBeVisible();
  await expect(page.locator("#personName")).toHaveText(MATCH);
  await page.keyboard.press("Escape");
  await t.locator("#connsCard [data-cgo]").click();
  await expect(t.locator("#matchesCard")).toBeInViewport();
});

/* knet-frontend#68: en Mi red cada persona se ve con su foto o su avatar guardados (foto › avatar › iniciales),
   con los datos del servidor: conexiones y directorio del evento. */
test("Mi red: foto, avatar o iniciales de cada persona según su cuenta (conexiones y directorio)", async ({ page }) => {
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const AV = { gender: "mujer", skin: 1, hair: "largo", hairColor: 1, outfit: 0, acc: "gafas", beard: false };
  const uid = (n) => `bbbbbbbb-0000-4000-8000-00000000000${n}`;
  const photo = (n) => `/api/users/${uid(n)}/photo?v=1700000000000`;
  const conns = [
    peerConnection(41, "Ana Foto", uid(1), { face: { photoUrl: photo(1), avatar: AV } }), // con foto: la foto gana al avatar
    peerConnection(42, "Bruno Avatar", uid(2), { face: { photoUrl: null, avatar: AV } }),
    peerConnection(43, "Carla Nada", uid(3), { face: { photoUrl: null, avatar: null } }),
    peerConnection(44, "Dario Roto", uid(4), { face: { photoUrl: "https://evil.test/x.png", avatar: { gender: "x", skin: 99 } } }), // inválidos: iniciales
  ];
  const attendees = [
    { userId: uid(5), name: "Elena Dir", initials: "ED", headline: "PM · Nubia", industry: "tech", interests: [], photoUrl: photo(5), avatar: null },
    { userId: uid(6), name: "Fabio Dir", initials: "FD", headline: "CTO · Rappi", industry: "tech", interests: [], photoUrl: null, avatar: AV },
    { userId: uid(7), name: "Gina Dir", initials: "GD", headline: "Data · Bancol", industry: "tech", interests: [], photoUrl: null, avatar: null },
  ];
  const api = await installMockApi(page, { connections: conns, attendees });
  await seedSession(page);
  await page.goto("/#red");
  await waitSync(api);
  const t = page.locator('#appPanel [data-react-tab="red"]');
  const av = (c) => t.locator(`#connsCard [data-avprof="${peerKey(c)}"]`);

  await expect(t.locator("#connsCard .cc")).toHaveCount(4);
  await expect(av(conns[0]).locator("img.peer-photo")).toHaveAttribute("src", `${MOCK_API}${photo(1)}`);
  await expect(av(conns[0]).locator(".av-svg")).toHaveCount(0);
  await expect(av(conns[1]).locator("svg.av-svg")).toBeVisible();
  await expect(av(conns[1])).toHaveClass(/has-avatar/);
  await expect(av(conns[1]).locator("img")).toHaveCount(0);
  for (const [c, ini] of [[conns[2], "CN"], [conns[3], "DR"]]) {
    await expect(av(c).locator("img, svg")).toHaveCount(0);
    await expect(av(c)).toHaveText(ini);
  }
  // El avatar queda en la ficha de la persona (A.people), validado; uno inválido no se guarda
  const A = await engineState(page);
  expect(A.people[peerKey(conns[1])].avatar).toEqual(AV);
  expect(A.people[peerKey(conns[3])].avatar).toBeUndefined();
  expect(A.people[peerKey(conns[3])].photo).toBeUndefined();

  // Directorio del evento: mismos criterios con los datos de GET /api/me/attendees
  const card = t.locator("#attendeesCard");
  await expect(card.locator(".att")).toHaveCount(3);
  const face = (i) => card.locator(".att").nth(i).locator(".conn-av");
  await expect(face(0).locator("img.peer-photo")).toHaveAttribute("src", `${MOCK_API}${photo(5)}`);
  await expect(face(1).locator("svg.av-svg")).toBeVisible();
  await expect(face(2)).toHaveText("GD");

  // Si alguien quita su foto y su avatar, al sincronizar vuelve a sus iniciales
  api.connections[0].contact.photoUrl = null;
  api.connections[0].contact.avatar = null;
  await page.reload();
  await waitSync(api);
  await expect(av(conns[0]).locator("img, svg")).toHaveCount(0);
  await expect(av(conns[0])).toHaveText("AF");
  expect(errors).toEqual([]);
});

/* La tarjeta de perfil (#m-person) muestra la cara de la persona con la misma regla que Mi red: foto › avatar › iniciales.
   Si la conexión no trae la cara (backend anterior) pero la persona está en el directorio del evento, se usa la de allí. */
test("tarjeta de perfil: foto, avatar o iniciales al abrirla desde Mi red (y avatar del directorio del evento)", async ({ page }) => {
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const AV = { gender: "hombre", skin: 3, hair: "corto", hairColor: 0, outfit: 2, acc: "credencial", beard: true };
  const uid = (n) => `cccccccc-0000-4000-8000-00000000000${n}`;
  const photo = `/api/users/${uid(1)}/photo?v=1700000000000`;
  const conns = [
    peerConnection(51, "Irene Foto", uid(1), { face: { photoUrl: photo, avatar: AV } }),
    peerConnection(52, "Jorge Avatar", uid(2), { face: { photoUrl: null, avatar: AV } }),
    peerConnection(53, "Karen Nada", uid(3), { face: { photoUrl: null, avatar: null } }),
    peerConnection(54, "Luis Directorio", uid(4)), // la conexión no trae foto ni avatar
  ];
  const attendees = [{ userId: uid(4), name: "Luis Directorio", initials: "LD", headline: "CTO · Logística", industry: "tech", interests: [], photoUrl: null, avatar: AV }];
  const api = await installMockApi(page, { connections: conns, attendees });
  await seedSession(page);
  await page.goto("/#red");
  await waitSync(api);
  const t = page.locator('#appPanel [data-react-tab="red"]');
  await expect(t.locator("#attendeesCard .att")).toHaveCount(1);
  const face = page.locator("#m-person .person-id > :first-child");
  const open = async (c) => {
    await t.locator(`#connsCard [data-avprof="${peerKey(c)}"]`).click();
    await expect(page.locator("#m-person")).toBeVisible();
    await expect(page.locator("#personName")).toHaveText(c.contact.name);
  };
  const close = async () => { await page.keyboard.press("Escape"); await expect(page.locator("#m-person")).toBeHidden(); };

  await open(conns[0]);
  await expect(face.locator("img.peer-photo")).toHaveAttribute("src", `${MOCK_API}${photo}`);
  await expect(face.locator(".av-svg")).toHaveCount(0);
  await expect(face).toHaveAttribute("aria-hidden", "true");
  await close();

  await open(conns[1]);
  await expect(face.locator("svg.av-svg")).toBeVisible();
  await expect(face).toHaveClass(/has-avatar/);
  await close();

  await open(conns[2]);
  await expect(face.locator("img, svg")).toHaveCount(0);
  await expect(face).toHaveText("KN");
  await close();

  await open(conns[3]);
  await expect(face.locator("svg.av-svg")).toBeVisible();
  await close();
  expect(errors).toEqual([]);
});
