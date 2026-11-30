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

/* knet-frontend#67: en el directorio del evento, el avatar (botón, también con teclado) y la tarjeta abren el perfil de la
   persona con su foto/avatar, cargo, intereses y la acción según la relación; los botones de la tarjeta no lo abren. */
test("directorio: el avatar o la tarjeta de un asistente abren su perfil con su cara, datos y acción para conectar", async ({ page }) => {
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const AV = { gender: "mujer", skin: 0, hair: "bob", hairColor: 2, outfit: 3, acc: "audifonos", beard: false };
  const uid = (n) => `dddddddd-0000-4000-8000-00000000000${n}`;
  const photo = `/api/users/${uid(1)}/photo?v=1700000000000`;
  const attendees = [
    { userId: uid(1), name: "Mara Foto", initials: "MF", headline: "Data Lead · Rappi", industry: "tech", interests: ["Datos", "MCP"], photoUrl: photo, avatar: null },
    { userId: uid(2), name: "Nico Avatar", initials: "NA", headline: "CTO · Nubia", industry: "tech", interests: [], photoUrl: null, avatar: AV },
  ];
  const api = await installMockApi(page, { attendees });
  await seedSession(page);
  await page.goto("/#red");
  await waitSync(api);
  const card = page.locator("#attendeesCard");
  await expect(card.locator(".att")).toHaveCount(2);
  const modal = page.locator("#m-person"), face = modal.locator(".person-id > :first-child");
  const K1 = `u:${uid(1)}`, K2 = `u:${uid(2)}`;

  // Avatar con teclado (Enter) → perfil con foto, cargo, intereses y «Enviar solicitud de conexión»
  const av1 = card.locator(`[data-avprof="${K1}"]`);
  await expect(av1.locator("img.peer-photo")).toHaveAttribute("src", `${MOCK_API}${photo}`);
  await av1.focus();
  await page.keyboard.press("Enter");
  await expect(modal).toBeVisible();
  await expect(page.locator("#personName")).toHaveText("Mara Foto");
  await expect(modal).toContainText("Data Lead · Rappi");
  await expect(modal).toContainText("Directorio del evento");
  await expect(modal).toContainText("Datos");
  await expect(modal).toContainText("MCP");
  await expect(face.locator("img.peer-photo")).toHaveAttribute("src", `${MOCK_API}${photo}`);
  await expect(page.locator("#personStatus")).toHaveText("Aún no conectan");

  // Conectar desde la tarjeta: solicitud real por peerUserId; la tarjeta pasa a «Solicitud enviada»
  await modal.locator('[data-pact="connect"]').click();
  await expect.poll(() => api.peerRequests.length).toBe(1);
  expect(api.peerRequests[0]).toMatchObject({ peerUserId: uid(1), source: "request" });
  await expect(page.locator("#personStatus")).toContainText("Solicitud enviada");
  await expect(modal.locator('[data-pact="cancel"]')).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(modal).toBeHidden();
  await expect(card.locator(`[data-attcancel="${K1}"]`)).toBeVisible();

  // Clic en la tarjeta (fuera de los botones) → perfil con su avatar
  await card.locator(`[data-attcard="${K2}"] .cc-role`).click();
  await expect(modal).toBeVisible();
  await expect(page.locator("#personName")).toHaveText("Nico Avatar");
  await expect(face.locator("svg.av-svg")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(modal).toBeHidden();

  // El botón «Conectar» de la tarjeta del directorio no abre el perfil
  await card.locator(`[data-attconn="${uid(2)}"]`).click();
  await expect.poll(() => api.peerRequests.length).toBe(2);
  await expect(modal).toBeHidden();

  // Desde «Solicitudes enviadas» el avatar también abre el perfil
  await page.locator(`#sentSec [data-avprof="${K2}"]`).click();
  await expect(page.locator("#personName")).toHaveText("Nico Avatar");
  await expect(face.locator("svg.av-svg")).toBeVisible();
  expect(errors).toEqual([]);
});

/* Chat 1:1: la cabecera muestra la cara de la persona (foto › avatar › iniciales), igual que Mi red */
test("chat: la cabecera muestra la foto o el avatar de la persona", async ({ page }) => {
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const AV = { gender: "hombre", skin: 2, hair: "ondulado", hairColor: 3, outfit: 1, acc: "ninguno", beard: false };
  const uid = (n) => `eeeeeeee-0000-4000-8000-00000000000${n}`;
  const photo = `/api/users/${uid(1)}/photo?v=1700000000000`;
  const conns = [
    peerConnection(61, "Olga Foto", uid(1), { face: { photoUrl: photo, avatar: null } }),
    peerConnection(62, "Pablo Avatar", uid(2), { face: { photoUrl: null, avatar: AV } }),
    peerConnection(63, "Rita Nada", uid(3), { face: { photoUrl: null, avatar: null } }),
  ];
  const api = await installMockApi(page, { connections: conns });
  await seedSession(page);
  await page.goto("/#red");
  await waitSync(api);
  const head = page.locator("#m-dm .dm-head .avatar");
  const chat = async (c) => {
    await page.locator(`#connsCard [data-cmsg="${peerKey(c)}"]`).click();
    await expect(page.locator("#m-dm")).toBeVisible();
    await expect(page.locator("#dmTitle")).toContainText(c.contact.name);
  };
  const close = async () => { await page.keyboard.press("Escape"); await expect(page.locator("#m-dm")).toBeHidden(); };

  await chat(conns[0]);
  await expect(head.locator("img.peer-photo")).toHaveAttribute("src", `${MOCK_API}${photo}`);
  await close();
  await chat(conns[1]);
  await expect(head.locator("svg.av-svg")).toBeVisible();
  await expect(head).toHaveClass(/has-avatar/);
  // El avatar de la cabecera sigue abriendo el perfil, también con su cara
  await head.click();
  await expect(page.locator("#m-person")).toBeVisible();
  await expect(page.locator("#m-person .person-id svg.av-svg")).toBeVisible();
  await page.keyboard.press("Escape");
  await expect(page.locator("#m-person")).toBeHidden(); // si no, el modal tapa la lista y el clic siguiente espera
  await chat(conns[2]);
  await expect(head.locator("img, svg")).toHaveCount(0);
  await expect(head).toHaveText("RN");
  await close();
  expect(errors).toEqual([]);
});

/* Marco equipado de otras personas (lo que desbloquearon con XP; el servidor ya filtra lo que no alcanzan, knet-backend#39):
   se ve alrededor de su avatar o foto en Mi red, el directorio, la tarjeta de perfil y el chat; uno desconocido no se pinta. */
test("marcos: el marco equipado de cada persona se ve en Mi red, directorio, perfil y chat", async ({ page }) => {
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const AV = { gender: "mujer", skin: 2, hair: "afro", hairColor: 0, outfit: 1, acc: "visor", beard: false };
  const uid = (n) => `ffffffff-0000-4000-8000-00000000000${n}`;
  const photo = `/api/users/${uid(2)}/photo?v=1700000000000`;
  const conns = [
    peerConnection(71, "Vera Vip", uid(1), { face: { photoUrl: null, avatar: { ...AV, frame: "vip" } } }),
    peerConnection(72, "Nora Neon", uid(2), { face: { photoUrl: photo, avatar: { ...AV, frame: "neon" } } }), // foto con marco
    peerConnection(73, "Fito Falso", uid(3), { face: { photoUrl: null, avatar: { ...AV, frame: "dorado" } } }), // marco que no existe
  ];
  const attendees = [{ userId: uid(4), name: "Dina Fintech", initials: "DF", headline: "CFO · Nubia", industry: "tech", interests: [], photoUrl: null, avatar: { ...AV, frame: "fintech" } }];
  const api = await installMockApi(page, { connections: conns, attendees });
  await seedSession(page);
  await page.goto("/#red");
  await waitSync(api);
  const t = page.locator('#appPanel [data-react-tab="red"]');
  const av = (k) => t.locator(`#connsCard [data-avprof="${k}"]`);
  const K = conns.map(peerKey);

  // Mi red: el marco alrededor del avatar (con su peinado y accesorio de XP) y de la foto; sin recortar el anillo
  await expect(av(K[0])).toHaveClass(/av-frame frame-vip/);
  await expect(av(K[0]).locator("svg.av-svg")).toBeVisible();
  expect(await av(K[0]).evaluate((el) => getComputedStyle(el).overflow)).toBe("visible");
  expect(await av(K[0]).evaluate((el) => getComputedStyle(el, "::before").content)).not.toBe("none");
  await expect(av(K[1])).toHaveClass(/av-frame frame-neon/);
  await expect(av(K[1]).locator("img.peer-photo")).toBeVisible();
  await expect(av(K[2])).not.toHaveClass(/av-frame/);
  await expect(av(K[2]).locator("svg.av-svg")).toBeVisible(); // el avatar sí, el marco desconocido no
  const A = await engineState(page);
  expect(A.people[K[0]].avatar.frame).toBe("vip");
  expect(A.people[K[2]].avatar.frame).toBeUndefined();

  // Directorio
  await expect(t.locator(`#attendeesCard [data-avprof="u:${uid(4)}"]`)).toHaveClass(/av-frame frame-fintech/);

  // Tarjeta de perfil y cabecera del chat
  await av(K[0]).click();
  await expect(page.locator("#m-person .person-id > :first-child")).toHaveClass(/av-frame frame-vip/);
  await page.keyboard.press("Escape");
  await expect(page.locator("#m-person")).toBeHidden();
  await t.locator(`#connsCard [data-cmsg="${K[0]}"]`).click();
  await expect(page.locator("#m-dm .dm-head .avatar")).toHaveClass(/av-frame frame-vip/);
  await page.keyboard.press("Escape");
  expect(errors).toEqual([]);
});
