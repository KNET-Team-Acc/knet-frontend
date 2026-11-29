import { describe, it, expect, vi } from "vitest";
import { queueOp, flushQueue, moveXp, adoptServerAction, sha256, verifyChain, notifPayload, mergeNotifs, mergeChat } from "./sync-core.js";

class Offline extends Error {}
const isOffline = (e) => e instanceof Offline;

describe("cola offline (A.outbox)", () => {
  it("encola en orden y una operación repetida (mismo tipo e id) reemplaza a la anterior al final", () => {
    const A = {};
    queueOp(A, { t: "mission", id: "m1" });
    queueOp(A, { t: "reg", id: "and", on: true });
    queueOp(A, { t: "checkin", id: "and:0:1" });
    queueOp(A, { t: "reg", id: "and", on: false }); // el usuario canceló: gana la última
    expect(A.outbox).toEqual([{ t: "mission", id: "m1" }, { t: "checkin", id: "and:0:1" }, { t: "reg", id: "and", on: false }]);
  });

  it("no confunde operaciones de distinto tipo con el mismo id", () => {
    const A = { outbox: [{ t: "photo", id: "me" }] };
    queueOp(A, { t: "survey", id: "me" });
    expect(A.outbox).toHaveLength(2);
  });

  it("reenvía en orden y vacía la cola; llama a onStep tras cada operación", async () => {
    const A = { outbox: [{ t: "a", id: 1 }, { t: "b", id: 2 }, { t: "c", id: 3 }] };
    const sent = [], onStep = vi.fn();
    await flushQueue(() => A, async (op) => { sent.push(op.t); }, isOffline, { onStep });
    expect(sent).toEqual(["a", "b", "c"]);
    expect(A.outbox).toEqual([]);
    expect(onStep).toHaveBeenCalledTimes(3);
  });

  it("sin conexión se detiene: la operación que falló y las siguientes se quedan para el próximo intento", async () => {
    const A = { outbox: [{ t: "a", id: 1 }, { t: "b", id: 2 }, { t: "c", id: 3 }] };
    const send = vi.fn(async (op) => { if (op.t === "b") throw new Offline("sin red"); });
    await expect(flushQueue(() => A, send, isOffline)).rejects.toBeInstanceOf(Offline);
    expect(send).toHaveBeenCalledTimes(2);
    expect(A.outbox.map((o) => o.t)).toEqual(["b", "c"]);
  });

  it("si el servidor rechaza una operación, se descarta (onDrop) y sigue con las demás", async () => {
    const A = { outbox: [{ t: "a", id: 1 }, { t: "b", id: 2 }, { t: "c", id: 3 }] };
    const onDrop = vi.fn();
    const err = new Error("400");
    await flushQueue(() => A, async (op) => { if (op.t === "b") throw err; }, isOffline, { onDrop });
    expect(onDrop).toHaveBeenCalledWith({ t: "b", id: 2 }, err);
    expect(A.outbox).toEqual([]);
  });

  it("respeta lo que cambia la cola mientras se envía (p. ej. un 409 que retira otra operación)", async () => {
    const A = { outbox: [{ t: "reg", id: "x" }, { t: "reg", id: "y" }, { t: "mission", id: "m" }] };
    const sent = [];
    await flushQueue(() => A, async (op) => {
      sent.push(`${op.t}:${op.id}`);
      if (op.id === "x") { A.outbox = A.outbox.filter((o) => o.id !== "y"); queueOp(A, { t: "dm", id: "nuevo" }); }
    }, isOffline);
    // La lista a enviar se fija al empezar; lo encolado durante el envío queda para la siguiente vuelta
    expect(sent).toEqual(["reg:x", "reg:y", "mission:m"]);
    expect(A.outbox).toEqual([{ t: "dm", id: "nuevo" }]);
  });

  it("lee el estado con el getter en cada paso (el motor puede reemplazar A mientras espera)", async () => {
    let A = { outbox: [{ t: "a", id: 1 }, { t: "b", id: 2 }] };
    const B = { outbox: [A.outbox[1], { t: "z", id: 9 }] }; // la cola se filtra por identidad de la operación
    await flushQueue(() => A, async (op) => { if (op.t === "a") A = B; }, isOffline);
    expect(B.outbox.map((o) => o.t)).toEqual(["z"]);
  });
});

describe("XP híbrida (A.xp = xpServidor + A.xpLocal)", () => {
  it("moveXp pasa la XP de una acción de local al servidor una sola vez", () => {
    const A = { xp: 150, xpLocal: 150, xpSynced: [] };
    moveXp(A, "mission:c3", 50, 50); // el servidor ya suma 50
    expect(A).toMatchObject({ xpLocal: 100, xp: 150, xpSynced: ["mission:c3"] });
    moveXp(A, "mission:c3", 50, 50); // confirmarla otra vez no resta de nuevo
    expect(A).toMatchObject({ xpLocal: 100, xp: 150, xpSynced: ["mission:c3"] });
  });

  it("sin el total del servidor no toca A.xp (lo corrige el próximo sync)", () => {
    const A = { xp: 300, xpLocal: 300, xpSynced: [] };
    moveXp(A, "checkin:and:0:1", 40);
    expect(A).toMatchObject({ xp: 300, xpLocal: 260 });
  });

  it("xpLocal nunca queda negativa", () => {
    const A = { xp: 10, xpLocal: 10 };
    moveXp(A, "conn:u:1", 100, 100);
    expect(A).toMatchObject({ xpLocal: 0, xp: 100, xpSynced: ["conn:u:1"] });
  });

  it("adoptServerAction: si la acción también era local, su XP local sobra; si no, solo se marca", () => {
    const A = { xp: 200, xpLocal: 200, xpSynced: [] };
    adoptServerAction(A, "mission:c1", 120, true);
    adoptServerAction(A, "mission:c2", 80, false); // hecha en otro dispositivo
    adoptServerAction(A, "mission:c2", 80, false);
    expect(A).toMatchObject({ xpLocal: 80, xpSynced: ["mission:c1", "mission:c2"] });
  });

  it("una misión offline confirmada online y un sync completo no suman dos veces", () => {
    const A = { xp: 100, xpLocal: 100, xpSynced: [] };
    A.xp += 50; A.xpLocal += 50;               // misión hecha sin conexión
    moveXp(A, "mission:c3", 50, 50);           // la cola la envía: el servidor suma 50
    adoptServerAction(A, "mission:c3", 50, true); // el sync la ve en el servidor y también en local
    A.xp = 50 + A.xpLocal;                     // A.xp = xpServidor + xpLocal
    expect(A).toMatchObject({ xp: 150, xpLocal: 100 });
  });
});

describe("cadena de consentimientos", () => {
  it("sha256 coincide con el vector de prueba de «abc»", async () => {
    expect(await sha256("abc")).toBe("ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");
  });

  async function chain(n) {
    const out = [];
    for (let i = 0; i < n; i++) {
      const rec = { id: i + 1, tipo: i ? "cambio_permiso" : "aceptacion", fechaUTC: `2027-01-0${i + 1}T00:00:00Z`, hashAnterior: i ? out[i - 1].hash : "inicio" };
      rec.hash = await sha256(JSON.stringify(rec));
      out.push(rec);
    }
    return out;
  }

  it("una cadena íntegra es válida, incluso con los campos que se escriben después del hash", async () => {
    const c = await chain(3);
    c[1].api = "guardado"; c[2].almacenamiento = "servidor"; c[0].errorServidor = "timeout"; c[2]._cuenta = "Tu cuenta KNET";
    expect(await verifyChain(c)).toBe(true);
    expect(await verifyChain([])).toBe(true);
  });

  it("detecta un registro alterado", async () => {
    const c = await chain(3);
    c[1].tipo = "revocacion";
    expect(await verifyChain(c)).toBe(false);
  });

  it("detecta un eslabón roto (hashAnterior que no apunta al registro previo)", async () => {
    const c = await chain(3);
    const forged = { ...c[2], hashAnterior: "0".repeat(64) };
    delete forged.hash;
    forged.hash = await sha256(JSON.stringify(forged)); // hash propio correcto, pero no encadena
    expect(await verifyChain([c[0], c[1], forged])).toBe(false);
  });

  it("detecta un registro quitado de en medio", async () => {
    const c = await chain(3);
    expect(await verifyChain([c[0], c[2]])).toBe(false);
  });
});

describe("notificaciones en el servidor", () => {
  it("notifPayload manda los campos propios y el resto en data", () => {
    const p = notifPayload({ id: "a1", type: "survey", title: "¿Qué tal?", sub: "Responde", at: 5, read: false, sv: true, hid: "and@1", done: true });
    expect(p).toEqual({ id: "a1", type: "survey", title: "¿Qué tal?", sub: "Responde", data: { hid: "and@1", done: true }, read: false, at: 5 });
  });

  it("mergeNotifs une por id, marca sv, propaga leídas y ordena de la más nueva a la más vieja", () => {
    const local = [{ id: "l1", type: "xp", title: "local", at: 30, read: false }, { id: "s1", type: "xp", title: "ya subida", at: 10, read: false }];
    const server = [{ id: "s1", type: "xp", title: "ya subida", at: 10, read: true }, { id: "s2", type: "survey", title: "otro dispositivo", sub: "", data: { hid: "x" }, at: 20, read: false }];
    const out = mergeNotifs(local, server);
    expect(out.map((n) => n.id)).toEqual(["l1", "s2", "s1"]);
    expect(out[2]).toMatchObject({ read: true, sv: true });
    expect(out[1]).toMatchObject({ hid: "x", sv: true });
    expect(out[0].sv).toBeUndefined(); // la local aún no se subió
  });

  it("descarta las subidas que ya no están en el servidor (borradas en otro dispositivo) solo si la lista está completa", () => {
    const local = [{ id: "gone", type: "xp", title: "x", at: 1, sv: true }, { id: "new", type: "xp", title: "y", at: 2 }];
    expect(mergeNotifs(local, []).map((n) => n.id)).toEqual(["new"]);
    const full = Array.from({ length: 3 }, (_, i) => ({ id: `s${i}`, type: "xp", title: "s", at: 10 + i }));
    expect(mergeNotifs(local, full, { max: 3 }).map((n) => n.id)).toEqual(["s2", "s1", "s0"]); // recortada al tope
  });

  it("una notificación suelta del SSE (partial) no borra las demás", () => {
    const local = [{ id: "a", type: "xp", title: "a", at: 1, sv: true }];
    const out = mergeNotifs(local, [{ id: "b", type: "conn", title: "b", at: 2 }], { partial: true });
    expect(out.map((n) => n.id)).toEqual(["b", "a"]);
  });
});

describe("historial del Concierge en el servidor", () => {
  const toLocal = (m) => (m.role === "user" ? { who: "me", html: m.content } : { who: "ai", html: m.content });

  it("conserva los mensajes locales sin sid y pone los del servidor en orden", () => {
    const local = [{ who: "ai", html: "Hola", at: 1 }, { who: "me", html: "vieja copia", sid: 7, at: 5 }];
    const server = [{ id: 7, role: "user", content: "¿Qué sigue?", at: new Date(5).toISOString() }, { id: 8, role: "assistant", content: "La keynote", at: new Date(6).toISOString() }];
    const out = mergeChat(local, server, toLocal);
    expect(out).toEqual([{ who: "ai", html: "Hola", at: 1 }, { who: "me", html: "¿Qué sigue?", sid: 7, at: 5 }, { who: "ai", html: "La keynote", sid: 8, at: 6 }]);
  });

  it("quita las copias locales de mensajes que el servidor ya no tiene y respeta el tope", () => {
    const local = [{ who: "me", html: "borrado", sid: 3, at: 2 }, { who: "ai", html: "local", at: 4 }];
    expect(mergeChat(local, [], toLocal)).toEqual([{ who: "ai", html: "local", at: 4 }]);
    const many = Array.from({ length: 50 }, (_, i) => ({ id: i + 1, role: "user", content: `m${i}`, at: new Date(100 + i).toISOString() }));
    const out = mergeChat([], many, toLocal, 40);
    expect(out).toHaveLength(40);
    expect(out[39].html).toBe("m49");
  });

  it("dos mensajes con la misma hora mantienen el orden del servidor (pregunta antes que respuesta)", () => {
    const t = new Date(9).toISOString();
    const out = mergeChat([], [{ id: 1, role: "user", content: "p", at: t }, { id: 2, role: "assistant", content: "r", at: t }], toLocal);
    expect(out.map((m) => m.who)).toEqual(["me", "ai"]);
  });
});
