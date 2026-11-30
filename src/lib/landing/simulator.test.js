import { describe, it, expect } from "vitest";
import { simAff, simRank, simInterests, simAnswer, st, sp, level, evInitials, simUrl } from "./simulator.js";
import { EVENTS, EV_INFO } from "@/data/events.js";

describe("vista previa de tu evento (lógica pura)", () => {
  it("la afinidad sube con los intereses en común, la industria y el objetivo, con tope de 98", () => {
    const ev = { tags: ["Agentes de IA", "Datos"], ind: ["tech"] };
    const none = simAff(ev, { ind: "banca", obj: "negocios", interests: [] });
    const one = simAff(ev, { ind: "banca", obj: "negocios", interests: ["Datos", "Cloud"] });
    const both = simAff(ev, { ind: "tech", obj: "aprender", interests: ["Datos", "Agentes de IA"] });
    expect(none.raw).toBe(40);
    expect(one.overlap).toEqual(["Datos"]);
    expect(one.raw).toBeGreaterThan(none.raw);
    expect(both.inInd).toBe(true);
    expect(both.raw).toBe(98);
    expect(simAff(ev, "tech").inInd).toBe(true); // compatibilidad: solo la industria
  });

  it("cada evento recibe un porcentaje distinto, aunque la afinidad bruta empate", () => {
    const evs = ["a", "b", "c", "d"].map((id) => ({ id, tags: ["Datos"], ind: ["tech"] }));
    const scores = simRank(evs, { ind: "tech", obj: "aprender", interests: ["Datos"] }).map((r) => r.a.score);
    expect(new Set(scores).size).toBe(4);
    expect(scores).toEqual([...scores].sort((x, y) => y - x));
  });

  it("con el catálogo real los porcentajes son distintos y cambian con los intereses", () => {
    const base = simRank(EVENTS, { ind: "tech", obj: "negocios", interests: ["Agentes de IA"] });
    const pct = base.map((r) => r.a.score);
    expect(new Set(pct).size).toBe(pct.length);
    const energy = simRank(EVENTS, { ind: "tech", obj: "negocios", interests: ["Transición energética", "Gemelos digitales"] });
    expect(energy[0].ev.id).toBe("and");
    expect(energy.map((r) => r.a.score)).not.toEqual(pct);
    expect(simInterests(EVENTS, "tech").slice(0, 3)).toEqual(["Agentes de IA", "MCP", "RAG"]);
    expect(new Set(simInterests(EVENTS, "tech")).size).toBe(simInterests(EVENTS, "tech").length);
  });

  it("ordena por afinidad, desempata por días confirmados y deja fuera exclusivos y demos", () => {
    const evs = [
      { id: "a", tags: [], ind: [], days: [] },
      { id: "b", tags: [], ind: [], days: ["2027-01-01"] },
      { id: "c", tags: [], ind: ["tech"] },
      { id: "x", tags: [], ind: ["tech"], lvl: 3 },
      { id: "y", tags: [], ind: ["tech"], demo: true },
    ];
    expect(simRank(evs, "tech").map((r) => r.ev.id)).toEqual(["c", "b", "a"]);
  });

  it("con el catálogo real, tecnología sugiere Edutechnia (como en el e2e)", () => {
    expect(simRank(EVENTS, "tech")[0].ev.name).toBe("Edutechnia 2027");
  });

  it("las respuestas del concierge escapan los datos del catálogo y usan el idioma pedido", () => {
    const list = [{ ev: { id: "z", name: "<b>X</b>", venue: "Sede", date: "Mayo" }, a: { score: 60 } }];
    const es = simAnswer("es", list, "z", {}, 0), en = simAnswer("en", list, "z", {}, 0);
    expect(es).toContain("&lt;b&gt;X&lt;/b&gt;");
    expect(es).not.toBe(en);
    expect(simAnswer("es", list, "z", {}, 2)).toBe(st("es", "sim.a3none"));
    expect(simAnswer("es", [], null, EV_INFO, 0)).toBe(st("es", "sim.empty"));
  });

  it("utilidades: st reemplaza {n}, sp envuelve, nivel cada 500 XP, iniciales y URLs http(s)", () => {
    expect(st("es", "no.existe")).toBe("no.existe");
    expect(sp('a"b')).toBe("<span>a&quot;b</span>");
    expect([level(0), level(499), level(500)]).toEqual([1, 1, 2]);
    expect(evInitials("AI Summit Colombia")).toBe("AS");
    expect(simUrl("javascript:alert(1)")).toBe("");
    expect(simUrl("https://x.co")).toBe("https://x.co");
  });
});
