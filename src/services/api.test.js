import { describe, it, expect, vi, beforeEach } from "vitest";

/**
 * Cliente de la API (src/services/api.js): errores ApiOffline / ApiError, refresh único del token,
 * eventos para el motor y cabeceras. El módulo lee la sesión de localStorage al cargarse, así que cada
 * prueba lo vuelve a importar con un localStorage y un fetch simulados.
 */
const BASE = "http://api.knet.test";
const UID = "11111111-2222-4333-8444-555555555555";

function memoryStorage(init = {}) {
  const m = new Map(Object.entries(init));
  return { getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k), _m: m };
}
const json = (status, body) => ({ status, ok: status >= 200 && status < 300, text: async () => (body === undefined ? "" : JSON.stringify(body)) });
const session = (extra = {}) => ({ accessToken: "acc-1", refreshToken: "ref-1-" + "x".repeat(30), userId: UID, email: "e2e@knet.test", ...extra });

async function load({ auth, store = {}, fetchImpl } = {}) {
  vi.resetModules();
  const ls = memoryStorage({ ...store, ...(auth ? { "knet-auth": JSON.stringify(auth) } : {}) });
  vi.stubGlobal("localStorage", ls);
  const fetch = vi.fn(fetchImpl || (async () => json(200, {})));
  vi.stubGlobal("fetch", fetch);
  const mod = await import("./api.js");
  return { ...mod, fetch, ls };
}
const headersOf = (call) => call[1].headers;

beforeEach(() => { vi.useRealTimers(); });

describe("errores", () => {
  it("sin red → ApiOffline", async () => {
    const { api, ApiOffline, isOffline } = await load({ fetchImpl: async () => { throw new TypeError("Failed to fetch"); } });
    const e = await api.getMe().catch((x) => x);
    expect(e).toBeInstanceOf(ApiOffline);
    expect(isOffline(e)).toBe(true);
  });

  it("503 (API sin base de datos o sin IA) → ApiOffline con el mensaje del servidor", async () => {
    const { api, ApiOffline } = await load({ fetchImpl: async () => json(503, { error: "ai_unavailable", message: "La IA no está disponible" }) });
    const e = await api.getMe().catch((x) => x);
    expect(e).toBeInstanceOf(ApiOffline);
    expect(e.message).toBe("La IA no está disponible");
  });

  it("4 s sin respuesta → ApiOffline (timeout)", async () => {
    vi.useFakeTimers();
    const { api, ApiOffline } = await load({
      fetchImpl: (url, { signal }) => new Promise((_, reject) => signal.addEventListener("abort", () => reject(Object.assign(new Error("aborted"), { name: "AbortError" })))),
    });
    const p = api.getMe().catch((x) => x);
    await vi.advanceTimersByTimeAsync(4000);
    const e = await p;
    expect(e).toBeInstanceOf(ApiOffline);
    expect(e.message).toBe("La API no respondió a tiempo");
  });

  it("error HTTP → ApiError con status, code y body", async () => {
    const body = { error: "event_full", message: "Aforo completo", capacity: 3 };
    const { api, ApiError, isOffline } = await load({ fetchImpl: async () => json(409, body) });
    const e = await api.register("and").catch((x) => x);
    expect(e).toBeInstanceOf(ApiError);
    expect(e).toMatchObject({ status: 409, code: "event_full", body, message: "Aforo completo" });
    expect(isOffline(e)).toBe(false);
  });

  it("409 legal_outdated avisa al motor con la versión exigida", async () => {
    const { api, onApiEvent } = await load({ auth: session(), fetchImpl: async () => json(409, { error: "legal_outdated", message: "Acepta los nuevos términos", required: "1.3" }) });
    const seen = vi.fn();
    onApiEvent("legal-outdated", seen);
    await api.getMe().catch(() => {});
    expect(seen).toHaveBeenCalledWith({ required: "1.3" });
  });
});

describe("sesión y refresh del token", () => {
  it("con sesión cada petición va con Authorization: Bearer", async () => {
    const { api, fetch } = await load({ auth: session() });
    await api.getMe();
    expect(fetch.mock.calls[0][0]).toBe(`${BASE}/api/me`);
    expect(headersOf(fetch.mock.calls[0])).toMatchObject({ Authorization: "Bearer acc-1" });
    expect(headersOf(fetch.mock.calls[0])["X-User-Id"]).toBeUndefined();
  });

  it("sin sesión, en desarrollo, usa el X-User-Id de knet-api-user", async () => {
    const { api, fetch } = await load({ store: { "knet-api-user": UID } });
    await api.getMe();
    expect(headersOf(fetch.mock.calls[0])).toMatchObject({ "X-User-Id": UID });
    expect(headersOf(fetch.mock.calls[0]).Authorization).toBeUndefined();
  });

  it("una sesión guardada con datos incompletos se descarta", async () => {
    const { hasSession } = await load({ auth: { accessToken: "a", refreshToken: "r", userId: "no-es-uuid" } });
    expect(hasSession()).toBe(false);
  });

  it("dos 401 a la vez piden un solo refresh y las dos peticiones se repiten con el token nuevo", async () => {
    let refreshes = 0;
    const { api, fetch, ls } = await load({
      auth: session(),
      fetchImpl: async (url, opts) => {
        if (url.endsWith("/api/auth/refresh")) {
          refreshes++;
          await new Promise((r) => setTimeout(r, 10)); // el refresh tarda: la segunda petición lo espera
          return json(200, { accessToken: "acc-2", refreshToken: "ref-2-" + "y".repeat(30), refreshExpiresAt: "2027-12-31T00:00:00Z" });
        }
        return opts.headers.Authorization === "Bearer acc-2" ? json(200, { ok: url }) : json(401, { error: "token_expired" });
      },
    });
    const [a, b] = await Promise.all([api.getMe(), api.listMissions()]);
    expect(refreshes).toBe(1);
    expect(a).toEqual({ ok: `${BASE}/api/me` });
    expect(b).toEqual({ ok: `${BASE}/api/me/missions` });
    expect(JSON.parse(ls.getItem("knet-auth"))).toMatchObject({ accessToken: "acc-2", userId: UID });
    // 2 intentos con el token viejo + 1 refresh + 2 repeticiones
    expect(fetch).toHaveBeenCalledTimes(5);
  });

  it("si el refresh falla se borra la sesión, se avisa session-expired y la petición falla con 401", async () => {
    const { api, onApiEvent, hasSession, ls, ApiError } = await load({
      auth: session(),
      fetchImpl: async (url) => (url.endsWith("/api/auth/refresh") ? json(401, { error: "invalid_refresh" }) : json(401, { error: "token_expired" })),
    });
    const expired = vi.fn();
    onApiEvent("session-expired", expired);
    const e = await api.getMe().catch((x) => x);
    expect(e).toBeInstanceOf(ApiError);
    expect(e.status).toBe(401);
    expect(expired).toHaveBeenCalledWith({ reason: "invalid_refresh" });
    expect(hasSession()).toBe(false);
    expect(ls.getItem("knet-auth")).toBeNull();
  });

  it("solo se refresca una vez por petición: un segundo 401 no entra en bucle", async () => {
    let refreshes = 0;
    const { api, ApiError } = await load({
      auth: session(),
      fetchImpl: async (url) => {
        if (url.endsWith("/api/auth/refresh")) { refreshes++; return json(200, { accessToken: "acc-2", refreshToken: "ref-2-" + "y".repeat(30) }); }
        return json(401, { error: "token_expired" });
      },
    });
    const e = await api.getMe().catch((x) => x);
    expect(e).toBeInstanceOf(ApiError);
    expect(refreshes).toBe(1);
  });

  it("login guarda la sesión y emite session-changed", async () => {
    const { api, onApiEvent, sessionUserId } = await load({
      fetchImpl: async () => json(200, { accessToken: "acc-9", refreshToken: "ref-9-" + "z".repeat(30), user: { id: UID, email: "e2e@knet.test" } }),
    });
    const changed = vi.fn();
    onApiEvent("session-changed", changed);
    await api.login("e2e@knet.test", "clave");
    expect(sessionUserId()).toBe(UID);
    expect(changed).toHaveBeenCalledWith({ userId: UID });
  });
});

describe("cuerpos", () => {
  it("JSON por defecto y binario tal cual en la foto de perfil", async () => {
    const { api, fetch } = await load({ auth: session(), fetchImpl: async () => json(200, { user: {} }) });
    await api.updateMe({ avatar: null });
    expect(headersOf(fetch.mock.calls[0])["Content-Type"]).toBe("application/json");
    expect(fetch.mock.calls[0][1].body).toBe('{"avatar":null}');
    const blob = new Blob([new Uint8Array([0xff, 0xd8, 0xff])], { type: "image/jpeg" });
    await api.uploadPhoto(blob);
    expect(fetch.mock.calls[1][1]).toMatchObject({ method: "PUT", body: blob });
    expect(headersOf(fetch.mock.calls[1])["Content-Type"]).toBe("image/jpeg");
  });
});

describe("misiones verificables y preguntas (knet-frontend#71)", () => {
  it("askQuestion y listQuestions usan /api/me/questions", async () => {
    const { api, fetch } = await load({ auth: session(), fetchImpl: async () => json(201, { question: { id: "7" } }) });
    await api.askQuestion("and:0:1", "¿Cómo empiezo con MCP?");
    expect(fetch.mock.calls[0][0]).toBe(`${BASE}/api/me/questions`);
    expect(fetch.mock.calls[0][1].method).toBe("POST");
    expect(JSON.parse(fetch.mock.calls[0][1].body)).toEqual({ sessionCode: "and:0:1", text: "¿Cómo empiezo con MCP?" });
    await api.listQuestions("and");
    expect(fetch.mock.calls[1][0]).toBe(`${BASE}/api/me/questions?eventId=and`);
  });

  it("una misión sin evidencia → ApiError 422 con el código mission_unmet", async () => {
    const { api, ApiError } = await load({ auth: session(), fetchImpl: async () => json(422, { error: "mission_unmet", message: "Aún no cumples la misión", progress: { met: false, cur: 0, need: 1 } }) });
    const e = await api.completeMission("tech-m1").catch((x) => x);
    expect(e).toBeInstanceOf(ApiError);
    expect(e.status).toBe(422);
    expect(e.code).toBe("mission_unmet");
  });
});
