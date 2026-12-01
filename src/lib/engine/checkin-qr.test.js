import { describe, expect, it } from "vitest";
import { byDay, qrFileName, qrSvg } from "./checkin-qr.js";
import { readCheckin } from "./checkin-code.js";

const TOKEN = `knetc1.o000000107:0:1.${"A".repeat(43)}`;

describe("qrSvg", () => {
  it("genera un SVG autónomo (xmlns), en blanco y negro y con su etiqueta escapada", () => {
    const svg = qrSvg(TOKEN, { label: 'QR de «Apertura» <b>"x"</b>' });
    expect(svg.startsWith('<svg xmlns="http://www.w3.org/2000/svg"')).toBe(true);
    expect(svg).toContain('fill="#000000"');
    expect(svg).toContain("&lt;b&gt;&quot;x&quot;&lt;/b&gt;");
    expect(svg).not.toContain("<b>");
    expect(svg).toMatch(/<path d="(M\d+ \d+h1v1h-1z)+"/);
  });
  it("el mismo token da siempre el mismo QR (estático: se puede reimprimir)", () => {
    expect(qrSvg(TOKEN)).toBe(qrSvg(TOKEN));
    expect(qrSvg(TOKEN)).not.toBe(qrSvg(TOKEN.replace(":0:1", ":0:2")));
  });
  it("el token que va en el QR es el que reconoce el escáner de la Agenda", () => {
    expect(readCheckin(TOKEN)).toEqual({ code: "o000000107:0:1", token: TOKEN });
  });
});

describe("qrFileName / byDay", () => {
  it("nombre de archivo sin «:»", () => {
    expect(qrFileName("o000000107:1:3")).toBe("qr-checkin-o000000107-1-3.svg");
  });
  it("agrupa por día y ordena por hora y slot", () => {
    const s = [
      { sessionCode: "e:1:0", day: 1, time: "09:00", slot: 0 },
      { sessionCode: "e:0:1", day: 0, time: "11:00", slot: 1 },
      { sessionCode: "e:0:2", day: 0, time: "08:30", slot: 2 },
    ];
    expect(byDay(s).map((d) => [d.day, d.sessions.map((x) => x.sessionCode)])).toEqual([[0, ["e:0:2", "e:0:1"]], [1, ["e:1:0"]]]);
    expect(byDay(null)).toEqual([]);
  });
});

describe("qrSvg se puede escanear", () => {
  it("el SVG decodificado con jsQR (el lector de la app sin BarcodeDetector) devuelve el token exacto", async () => {
    const { default: jsQR } = await import("jsqr");
    const svg = qrSvg(TOKEN), [, , , w] = /viewBox="(-?\d+) (-?\d+) (\d+) (\d+)"/.exec(svg).map(Number);
    const scale = 6, size = w * scale, px = new Uint8ClampedArray(size * size * 4).fill(255);
    for (const [, x, y] of svg.matchAll(/M(\d+) (\d+)h1v1h-1z/g)) {
      for (let dy = 0; dy < scale; dy++) for (let dx = 0; dx < scale; dx++) {
        const i = (((+y + 4) * scale + dy) * size + ((+x + 4) * scale + dx)) * 4; px[i] = px[i + 1] = px[i + 2] = 0;
      }
    }
    expect(jsQR(px, size, size)?.data).toBe(TOKEN);
  });
});
