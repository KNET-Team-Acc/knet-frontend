import { describe, expect, it } from "vitest";
import { checkinCode, checkinPayload, matchCheckin } from "./checkin-code.js";

describe("checkinCode", () => {
  it("lee el texto knet:checkin:<código> y las URL con #checkin= / ?checkin=", () => {
    expect(checkinCode("knet:checkin:and:0:2")).toBe("and:0:2");
    expect(checkinCode("https://knet.app/#checkin=AND:1:3")).toBe("and:1:3");
    expect(checkinCode("https://knet.app/?x=1&checkin=ev7:0:0")).toBe("ev7:0:0");
  });
  it("rechaza lo que no es un código de check-in completo", () => {
    expect(checkinCode("and:0:2")).toBeNull(); // sin prefijo: cualquier QR podría parecerse
    expect(checkinCode("knet:checkin:and:0")).toBeNull();
    expect(checkinCode("knet:checkin:and:0:2:9")).toBeNull();
    expect(checkinCode("knet1.abc.def")).toBeNull();
    expect(checkinCode(null)).toBeNull();
  });
  it("checkinPayload es lo que checkinCode reconoce", () => {
    expect(checkinCode(checkinPayload("med:2:1"))).toBe("med:2:1");
  });
});

describe("matchCheckin", () => {
  it("solo acepta el código de esa sesión", () => {
    expect(matchCheckin("knet:checkin:and:0:2", "and:0:2")).toEqual({ ok: true, code: "and:0:2" });
    expect(matchCheckin("knet:checkin:and:0:3", "and:0:2")).toEqual({ ok: false, reason: "other", code: "and:0:3" });
  });
  it("distingue un QR de conexión de un QR ajeno a KNET", () => {
    expect(matchCheckin("knet1.payload.sig", "and:0:2")).toEqual({ ok: false, reason: "conn" });
    expect(matchCheckin("https://example.com", "and:0:2")).toEqual({ ok: false, reason: "foreign" });
  });
});
