import { describe, expect, it } from "vitest";
import { checkinCode, checkinPayload, matchCheckin, readCheckin } from "./checkin-code.js";

const SIG = "A".repeat(43);
const signed = (code) => `knetc1.${code}.${SIG}`;

describe("readCheckin / checkinCode", () => {
  it("lee el QR firmado knetc1.<código>.<firma> (eventos del panel) y conserva el token", () => {
    expect(readCheckin(signed("o123abc:0:1"))).toEqual({ code: "o123abc:0:1", token: signed("o123abc:0:1") });
    expect(readCheckin(`  ${signed("o1:1:0")}\n`)).toEqual({ code: "o1:1:0", token: signed("o1:1:0") });
  });
  it("lee el formato sin firma knet:checkin:<código> y las URL con #checkin= / ?checkin=", () => {
    expect(readCheckin("knet:checkin:and:0:2")).toEqual({ code: "and:0:2", token: null });
    expect(checkinCode("https://knet.app/#checkin=AND:1:3")).toBe("and:1:3");
    expect(checkinCode("https://knet.app/?x=1&checkin=ev7:0:0")).toBe("ev7:0:0");
  });
  it("rechaza lo que no es un código de check-in completo", () => {
    expect(checkinCode("and:0:2")).toBeNull(); // sin prefijo: cualquier QR podría parecerse
    expect(checkinCode("knet:checkin:and:0")).toBeNull();
    expect(checkinCode("knet:checkin:and:0:2:9")).toBeNull();
    expect(checkinCode("knetc1.and:0:2.corta")).toBeNull(); // firma incompleta
    expect(checkinCode(`knetc1.and:0:2.${SIG}.extra`)).toBeNull();
    expect(checkinCode("knet1.abc.def")).toBeNull();
    expect(checkinCode(null)).toBeNull();
  });
  it("checkinPayload es lo que checkinCode reconoce", () => {
    expect(checkinCode(checkinPayload("med:2:1"))).toBe("med:2:1");
  });
});

describe("matchCheckin", () => {
  it("evento del panel: solo el QR firmado de esa charla, con su token", () => {
    expect(matchCheckin(signed("o1:0:2"), "o1:0:2", { hosted: true })).toEqual({ ok: true, code: "o1:0:2", token: signed("o1:0:2") });
    expect(matchCheckin("knet:checkin:o1:0:2", "o1:0:2", { hosted: true })).toEqual({ ok: false, reason: "unsigned" });
  });
  it("catálogo: el formato sin firma; un QR firmado no corresponde", () => {
    expect(matchCheckin("knet:checkin:and:0:2", "and:0:2")).toEqual({ ok: true, code: "and:0:2", token: null });
    expect(matchCheckin(signed("and:0:2"), "and:0:2")).toEqual({ ok: false, reason: "catalog" });
  });
  it("distingue otra charla del mismo evento de otro evento", () => {
    expect(matchCheckin(signed("o1:0:3"), "o1:0:2", { hosted: true })).toEqual({ ok: false, reason: "other", code: "o1:0:3" });
    expect(matchCheckin(signed("o9:0:2"), "o1:0:2", { hosted: true })).toEqual({ ok: false, reason: "event", code: "o9:0:2" });
    expect(matchCheckin("knet:checkin:and:0:3", "and:0:2")).toEqual({ ok: false, reason: "other", code: "and:0:3" });
  });
  it("distingue un QR de conexión de un QR ajeno a KNET", () => {
    expect(matchCheckin("knet1.payload.sig", "and:0:2")).toEqual({ ok: false, reason: "conn" });
    expect(matchCheckin("https://example.com", "and:0:2")).toEqual({ ok: false, reason: "foreign" });
  });
});
