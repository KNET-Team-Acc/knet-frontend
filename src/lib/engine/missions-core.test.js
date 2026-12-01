import { describe, it, expect } from "vitest";
import { COMMON_M } from "@/data/gamification.js";
import { IND } from "@/data/industries.js";
import { MAIN_EV } from "@/data/events.js";
import { EVENT_GOALS, GOAL_TYPES, evaluate, goalOf, goTarget, slotCode } from "./missions-core.js";

const base = { mainEv: "and", checkins: [], questions: [], surveys: [], coffees: [], conns: [] };
const facts = (extra) => ({ ...base, ...extra });
const ses = (code, kind, ev = code.split(":")[0]) => ({ code, ev, kind });

describe("evaluate (misiones verificables, knet-frontend#71)", () => {
  it("check-in por slot de la agenda curada y por tipo de sesión", () => {
    const g = { t: "checkin", slot: 1 };
    expect(slotCode(g, "and")).toBe("and:0:1");
    expect(evaluate(g, facts())).toEqual({ met: false, cur: 0, need: 1 });
    expect(evaluate(g, facts({ checkins: [ses("and:1:1", "Panel")] })).met).toBe(false);
    expect(evaluate(g, facts({ checkins: [ses("and:0:1", "Deep dive")] })).met).toBe(true);
    expect(evaluate({ t: "checkin", kind: "Keynote" }, facts({ checkins: [ses("cop:2:0", "Keynote")] })).met).toBe(true);
  });

  it("una pregunta no es un check-in, y repetir preguntas en la misma sesión no suma", () => {
    expect(evaluate({ t: "question", slot: 1 }, facts({ checkins: [ses("and:0:1", "Deep dive")] })).met).toBe(false);
    const q = ses("and:0:0", "Keynote");
    expect(evaluate({ t: "question", kind: "Keynote", n: 2 }, facts({ questions: [q, q] }))).toEqual({ met: false, cur: 1, need: 2 });
    expect(evaluate({ t: "question", kind: "Keynote" }, facts({ questions: [q] })).met).toBe(true);
  });

  it("calificar exige haber hecho check-in en esa sesión", () => {
    const g = { t: "survey", attended: true };
    expect(evaluate(g, facts({ surveys: [ses("and:0:1", "Panel")] })).met).toBe(false);
    expect(evaluate(g, facts({ surveys: [{ code: "", ev: "and", kind: null }], checkins: [ses("and:0:1", "Panel")] })).met).toBe(false);
    expect(evaluate(g, facts({ surveys: [ses("and:0:1", "Panel")], checkins: [ses("and:0:1", "Panel")] })).met).toBe(true);
  });

  it("café y conexiones (n, source)", () => {
    expect(evaluate({ t: "coffee" }, facts({ coffees: [{ ev: null }] })).met).toBe(true);
    expect(evaluate({ t: "conn", n: 2 }, facts({ conns: [{ source: "request" }] }))).toEqual({ met: false, cur: 1, need: 2 });
    expect(evaluate({ t: "conn", source: "qr" }, facts({ conns: [{ source: "request" }] })).met).toBe(false);
    expect(evaluate({ t: "conn", source: "qr" }, facts({ conns: [{ source: "qr" }] })).met).toBe(true);
  });

  it("sin objetivo (o uno desconocido) nunca se cumple", () => {
    expect(evaluate(null, facts({ checkins: [ses("and:0:0", "Keynote")] })).met).toBe(false);
    expect(evaluate({ t: "tocar-totem" }, facts()).met).toBe(false);
  });
});

describe("goalOf", () => {
  it("misiones del panel: objetivo según el tipo, limitado a su evento", () => {
    const m = (type) => ({ kind: "event", eventId: "o1", tags: [type] });
    expect(goalOf(m("presencial"))).toEqual({ t: "checkin", ev: "o1" });
    expect(goalOf(m("networking"))).toEqual({ t: "net", ev: "o1" });
    expect(goalOf(m("contenido"))).toEqual({ t: "question", ev: "o1" });
    expect(goalOf(m("quiz"))).toEqual({ t: "survey", ev: "o1" });
    expect(goalOf(m(undefined))).toBeNull();
    expect(evaluate(goalOf(m("presencial")), facts({ checkins: [ses("and:0:0", "Keynote")] })).met).toBe(false);
    expect(evaluate(goalOf(m("presencial")), facts({ checkins: [ses("o1:0:1", "Taller")] })).met).toBe(true);
    expect(Object.keys(EVENT_GOALS).sort()).toEqual(["contenido", "networking", "presencial", "quiz"]);
  });
});

describe("goTarget («Ir»)", () => {
  const sessions = [{ id: "and:0:0", ev: "and", kind: "Keynote" }, { id: "and:0:1", ev: "and", kind: "Deep dive" }, { id: "and:1:0", ev: "and", kind: "Keynote" }];
  it("check-in y pregunta llevan a la sesión; la pregunta abre el modal", () => {
    expect(goTarget({ t: "question", kind: "Keynote" }, { mainEv: "and", sessions })).toEqual({ view: "session", ses: "and:0:0", ask: true });
    expect(goTarget({ t: "checkin", slot: 1 }, { mainEv: "and", sessions })).toEqual({ view: "session", ses: "and:0:1", ask: false });
    // con el check-in del primer keynote hecho, lleva al siguiente
    expect(goTarget({ t: "checkin", kind: "Keynote" }, { mainEv: "and", sessions, attended: ["and:0:0"] }).ses).toBe("and:1:0");
    expect(goTarget({ t: "checkin", slot: 3 }, { mainEv: "and", sessions })).toEqual({ view: "agenda" });
  });
  it("calificar abre la encuesta pendiente de una sesión con check-in; si no hay, la agenda", () => {
    const surveys = [{ hid: "ses:and:0:1@1", code: "and:0:1", kind: "Deep dive", done: false }];
    expect(goTarget({ t: "survey", attended: true }, { mainEv: "and", sessions, surveys })).toEqual({ view: "session", ses: "and:0:0", ask: false });
    expect(goTarget({ t: "survey", attended: true }, { mainEv: "and", sessions, surveys, attended: ["and:0:1"] })).toEqual({ view: "survey", hid: "ses:and:0:1@1" });
  });
  it("café, conexiones y escaneo van a Mi red", () => {
    expect(goTarget({ t: "coffee" }).view).toBe("coffee");
    expect(goTarget({ t: "conn", n: 2 }).view).toBe("conn");
    expect(goTarget({ t: "conn", source: "qr" }).view).toBe("scan");
  });
});

describe("catálogo", () => {
  const all = [...COMMON_M, ...Object.values(IND).flatMap((d) => d.missions)];
  it("códigos únicos y objetivo verificable en todas", () => {
    expect(new Set(all.map((m) => m.code)).size).toBe(all.length);
    all.forEach((m) => expect(GOAL_TYPES, m.code).toContain(m.goal && m.goal.t));
  });
  it("los slots apuntan a sesiones de la agenda curada de su industria (día 0 del evento principal)", () => {
    expect(MAIN_EV).toBe("and");
    Object.values(IND).forEach((d) => d.missions.filter((m) => m.goal.slot != null).forEach((m) => expect(d.agenda[m.goal.slot], m.code).toBeTruthy()));
  });
  it("no quedan misiones simuladas (tótem, stands, quiz, muro)", () => {
    expect(all.filter((m) => /tótem|stand|quiz|muro/i.test(m.title))).toEqual([]);
  });
});
