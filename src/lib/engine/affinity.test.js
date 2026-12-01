import { describe, it, expect } from "vitest";
import { personAffinity, missionAffinity, rankDistinct, groupProgress, overlap, normTxt, tieBreak } from "./affinity.js";

const ME = { key: "u:me", ind: "tech", interests: ["Agentes de IA", "RAG", "MCP", "Datos"] };
const peer = (key, extra) => ({ key, ind: "tech", interests: [], likes: [], goal: "", headline: "", ...extra });

describe("overlap / normTxt", () => {
  it("compara sin tildes ni mayúsculas y sin repetir", () => {
    expect(normTxt("  Gestión   del Cambio ")).toBe("gestion del cambio");
    expect(overlap(["Gestión del cambio", "RAG", "rag"], ["gestion del cambio", "RAG"])).toEqual(["Gestión del cambio", "RAG"]);
    expect(overlap(null, ["x"])).toEqual([]);
  });
});

describe("personAffinity", () => {
  it("es determinística y queda en 20–97", () => {
    const p = peer("c:1", { interests: ["RAG", "MCP"] });
    const a = personAffinity(ME, p).raw, b = personAffinity(ME, p).raw;
    expect(a).toBe(b);
    expect(a).toBeGreaterThanOrEqual(20);
    expect(a).toBeLessThanOrEqual(97);
  });
  it("sube con más intereses en común, objetivo afín y misma industria", () => {
    const none = personAffinity(ME, peer("c:1", { ind: "banca", interests: ["Open Finance"] })).raw;
    const some = personAffinity(ME, peer("c:1", { ind: "banca", interests: ["RAG"] })).raw;
    const many = personAffinity(ME, peer("c:1", { interests: ["RAG", "MCP", "Agentes de IA"], goal: "Escalar Datos en su empresa", headline: "CTO · Fintech" })).raw;
    expect(some).toBeGreaterThan(none);
    expect(many).toBeGreaterThan(some);
    expect(many).toBeGreaterThan(80);
    expect(none).toBeLessThan(45);
  });
  it("cambia con el perfil de quien mira", () => {
    const p = peer("c:1", { interests: ["Open Finance", "Riesgo crediticio"] });
    const tech = personAffinity(ME, p).raw;
    const banca = personAffinity({ key: "u:me", ind: "tech", interests: ["Open Finance", "Riesgo crediticio"] }, p).raw;
    expect(banca).toBeGreaterThan(tech + 20);
  });
  it("dos personas con datos idénticos no empatan (desempate por persona, máx. 3 puntos)", () => {
    const a = personAffinity(ME, peer("c:1", { interests: ["RAG"] })).raw, b = personAffinity(ME, peer("c:2", { interests: ["RAG"] })).raw;
    expect(a).not.toBe(b);
    expect(Math.abs(a - b)).toBeLessThan(3);
    expect(tieBreak("x", 3)).toBeGreaterThanOrEqual(0);
    expect(tieBreak("x", 3)).toBeLessThan(3);
  });
  it("sin datos de la persona no se inventa una afinidad alta", () => {
    expect(personAffinity(ME, {}).raw).toBeLessThan(40);
    expect(personAffinity({}, {}).raw).toBeGreaterThanOrEqual(20);
  });
});

describe("missionAffinity", () => {
  const g1 = { id: "g1", tags: ["Agentes de IA", "MCP", "RAG"] }, g3 = { id: "g3", tags: ["Open Finance", "Startups"] };
  it("la misma persona tiene un porcentaje distinto según los temas de la misión", () => {
    const p = peer("c:1", { interests: ["MCP", "RAG"] }), base = personAffinity(ME, p).raw;
    const m1 = missionAffinity(base, p, ME, g1), m3 = missionAffinity(base, p, ME, g3);
    expect(m1.fit).toEqual(["MCP", "RAG"]);
    expect(m3.fit).toEqual([]);
    expect(m1.raw).toBeGreaterThan(m3.raw + 15);
  });
  it("sin base usa 50 y se acota a 15–98", () => {
    expect(missionAffinity(undefined, {}, {}, {}).raw).toBeGreaterThanOrEqual(36);
    expect(missionAffinity(100, peer("c:1", { interests: ["MCP", "RAG"] }), ME, g1).raw).toBeLessThanOrEqual(98);
    expect(missionAffinity(-50, {}, {}, {}).raw).toBe(15);
  });
});

describe("rankDistinct", () => {
  it("da enteros distintos en el orden de entrada; el más afín conserva su redondeo", () => {
    expect(rankDistinct([70.2, 70.4, 90.1, 70.3])).toEqual([68, 70, 90, 69]);
    expect(rankDistinct([])).toEqual([]);
    expect(new Set(rankDistinct([50, 50, 50, 50])).size).toBe(4);
  });
  it("no pasa de 100 ni baja de 1", () => {
    expect(rankDistinct([120, 1, 1])).toEqual([100, 1, 1]);
    expect(Math.max(...rankDistinct([99.9, 99.8]))).toBe(100);
  });
});

describe("groupProgress", () => {
  it("0 % sin empezar, invitada o en curso sin que nadie haya completado", () => {
    expect(groupProgress(undefined, 2)).toEqual({ done: 0, goal: 2, pct: 0 });
    expect(groupProgress({ status: "invited", with: "u:1" }, 2).pct).toBe(0);
    expect(groupProgress({ status: "active", with: "u:1" }, 2).pct).toBe(0);
  });
  it("cuenta los miembros que completaron sobre el objetivo", () => {
    expect(groupProgress({ status: "active", doneBy: ["me"] }, 2)).toEqual({ done: 1, goal: 2, pct: 50 });
    expect(groupProgress({ status: "active", doneBy: ["me"] }, 3)).toEqual({ done: 1, goal: 3, pct: 33 });
    expect(groupProgress({ status: "active", doneBy: ["me", "u:1"] }, 3)).toEqual({ done: 2, goal: 3, pct: 67 });
    expect(groupProgress({ status: "active", doneBy: ["me", "me"] }, 2).done).toBe(1); // sin duplicados
  });
  it("completada = 100 % y nunca pasa de 100 ni del objetivo", () => {
    expect(groupProgress({ status: "done" }, 2)).toEqual({ done: 2, goal: 2, pct: 100 });
    expect(groupProgress({ status: "active", doneBy: ["me", "a", "b", "c"] }, 2)).toEqual({ done: 2, goal: 2, pct: 100 });
  });
  it("objetivo inválido se trata como 1 miembro", () => {
    expect(groupProgress({ doneBy: ["me"] }, 0)).toEqual({ done: 1, goal: 1, pct: 100 });
    expect(groupProgress({}, "x").goal).toBe(1);
  });
});
