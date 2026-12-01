import { describe, expect, it } from "vitest";
import { buildHistory, chatKey, clearChat, clearedBefore, hasSelfCorrection, inChat, visibleChat } from "./concierge-core.js";
import { mergeChat } from "./sync-core.js";

const plain = (m) => m.html;
const chat = [
  { who: "ai", html: "Hola, Ana. ¿En qué te ayudo?" }, // saludo anterior (sin ev): se ve en todos los eventos
  { who: "me", html: "¿Próxima sesión?", ev: "and" },
  { who: "ai", html: "Es «Datos» a las 10:15 en Sala Nova.", ev: "and", srv: true, sid: 2 },
  { who: "me", html: "¿Quién está en la sala de al lado?", ev: "and" },
  { who: "ai", html: "Respuesta del Concierge local", ev: "and" }, // sin srv: local, no va a la IA
  { who: "me", html: "¿Y la misión?", ev: "and" },
  { who: "ai", html: "Te debo una corrección: inventé datos.", ev: "and", srv: true, sid: 6 },
  { who: "me", html: "Hola desde otro evento", ev: "mde" },
  { who: "ai", html: "Hola, aquí tu agenda de Medellín.", ev: "mde", srv: true, sid: 8 },
];

describe("conversación por evento", () => {
  it("cada evento ve solo su conversación (y los mensajes anteriores sin ev)", () => {
    expect(visibleChat(chat, "and").map((m) => m.html)).not.toContain("Hola desde otro evento");
    expect(visibleChat(chat, "mde").map((m) => m.html)).toEqual(["Hola, Ana. ¿En qué te ayudo?", "Hola desde otro evento", "Hola, aquí tu agenda de Medellín."]);
    expect(inChat({ who: "me", html: "x", ev: null }, null)).toBe(true);
    expect(inChat({ who: "me", html: "x", ev: null }, "and")).toBe(false);
    expect(chatKey(null)).toBe("");
  });

  it("«Nueva conversación» borra solo la del evento activo", () => {
    const rest = clearChat(chat, "and");
    expect(visibleChat(rest, "and")).toEqual([]);
    expect(rest.map((m) => m.html)).toEqual(["Hola desde otro evento", "Hola, aquí tu agenda de Medellín."]);
  });
});

describe("historial para la IA", () => {
  it("solo pares con respuesta del servidor, del mismo evento y sin auto-correcciones", () => {
    expect(buildHistory(chat, "and", plain)).toEqual([
      { role: "user", content: "¿Próxima sesión?" }, { role: "assistant", content: "Es «Datos» a las 10:15 en Sala Nova." },
    ]);
    expect(buildHistory(chat, "mde", plain).map((m) => m.content)).toEqual(["Hola desde otro evento", "Hola, aquí tu agenda de Medellín."]);
  });

  it("la pregunta en curso (sin respuesta) no entra y se limita a los últimos mensajes", () => {
    const long = [];
    for (let i = 0; i < 10; i++) long.push({ who: "me", html: `q${i}`, ev: "and" }, { who: "ai", html: `a${i}`, ev: "and", srv: true });
    long.push({ who: "me", html: "pregunta nueva", ev: "and" });
    const h = buildHistory(long, "and", plain, 6);
    expect(h).toHaveLength(6);
    expect(h[0]).toEqual({ role: "user", content: "q7" });
    expect(h.at(-1)).toEqual({ role: "assistant", content: "a9" });
  });

  it("detecta las frases de auto-corrección (ES y EN)", () => {
    for (const t of ["Te debo una corrección", "mi respuesta anterior estaba equivocada", "Disculpa la confusión", "Inventé datos", "Me equivoqué", "Sorry, my previous answer was wrong"]) expect(hasSelfCorrection(t)).toBe(true);
    expect(hasSelfCorrection("Tu próxima sesión es a las 10:15 en Sala Nova.")).toBe(false);
  });
});

describe("sync tras borrar", () => {
  it("los mensajes del servidor anteriores al borrado no vuelven", () => {
    const cleared = { and: Date.parse("2026-12-01T10:00:00Z") };
    expect(clearedBefore(cleared, "and", "2026-12-01T09:59:00Z")).toBe(true);
    expect(clearedBefore(cleared, "and", "2026-12-01T10:01:00Z")).toBe(false);
    expect(clearedBefore(cleared, "mde", "2026-12-01T09:00:00Z")).toBe(false);
    const server = [
      { id: 1, role: "user", content: "viejo", eventId: "and", at: "2026-12-01T09:00:00Z" },
      { id: 2, role: "user", content: "nuevo", eventId: "and", at: "2026-12-01T10:05:00Z" },
    ];
    const merged = mergeChat([], server, (m) => ({ who: "me", html: m.content, ev: m.eventId }), 40, (m) => clearedBefore(cleared, m.eventId, m.at));
    expect(merged.map((m) => m.html)).toEqual(["nuevo"]);
  });
});
