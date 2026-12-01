import { describe, it, expect } from "vitest";
import { photoFileError, squareCrop, isPhotoData, PHOTO_FILE_MAX, PHOTO_ACCEPT } from "./photo-rules.js";

const file = (type, size, name = "foto") => ({ type, size, name });

describe("photoFileError", () => {
  it("acepta JPEG, PNG, WebP, GIF y HEIC", () => {
    for (const t of ["image/jpeg", "image/png", "image/webp", "image/gif", "image/heic", "image/heif"]) expect(photoFileError(file(t, 1000))).toBeNull();
    expect(PHOTO_ACCEPT.split(",")).toContain("image/png");
  });
  it("rechaza lo que no es una foto admitida", () => {
    expect(photoFileError(file("application/pdf", 1000, "doc.pdf"))).toBe("type");
    expect(photoFileError(file("image/svg+xml", 1000, "logo.svg"))).toBe("type");
    expect(photoFileError(file("text/plain", 10, "a.txt"))).toBe("type");
    expect(photoFileError(null)).toBe("type");
  });
  it("sin tipo, decide por la extensión (HEIC en algunos navegadores)", () => {
    expect(photoFileError(file("", 1000, "IMG_0001.HEIC"))).toBeNull();
    expect(photoFileError(file("", 1000, "notas.txt"))).toBe("type");
  });
  it("rechaza archivos vacíos o de más de 25 MB", () => {
    expect(photoFileError(file("image/png", 0))).toBe("empty");
    expect(photoFileError(file("image/png", PHOTO_FILE_MAX))).toBeNull();
    expect(photoFileError(file("image/png", PHOTO_FILE_MAX + 1))).toBe("size");
  });
});

describe("squareCrop", () => {
  it("centra el recorte en el lado menor", () => {
    expect(squareCrop(640, 480)).toEqual([80, 0, 480]);
    expect(squareCrop(300, 500)).toEqual([0, 100, 300]);
    expect(squareCrop(256, 256)).toEqual([0, 0, 256]);
  });
  it("sin medidas no hay recorte", () => {
    expect(squareCrop(0, 100)).toBeNull();
    expect(squareCrop(undefined, 100)).toBeNull();
  });
});

describe("isPhotoData", () => {
  it("solo admite data URL WebP/JPEG en base64", () => {
    expect(isPhotoData("data:image/webp;base64,AAAA")).toBe(true);
    expect(isPhotoData("data:image/jpeg;base64,AA+/=")).toBe(true);
    expect(isPhotoData("data:image/png;base64,AAAA")).toBe(false);
    expect(isPhotoData("data:image/webp;base64,<script>")).toBe(false);
    expect(isPhotoData("https://x.test/a.webp")).toBe(false);
    expect(isPhotoData(null)).toBe(false);
  });
});
