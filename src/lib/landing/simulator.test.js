import { describe, it, expect } from "vitest";
import { simAff, simRank, simAnswer, st, sp, level, evInitials, simUrl } from "./simulator.js";
import { EVENTS, EV_INFO } from "@/data/events.js";

describe("vista previa de tu evento (lógica pura)", () => {
  it("la afinidad suma temas en común y la industria del evento, con tope de 97 %", () => {
    const ev = { tags: ["Agentes de IA", "Datos"], ind: ["tech"] };
    const a = simAff(ev, "tech");
    expect(a.inInd).toBe(true);
    expect(a.score).toBe(Math.min(97, 52 + a.overlap.length * 14 + 12));
    expect(simAff({ tags: [], ind: [] }, "tech").score).toBe(52);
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
