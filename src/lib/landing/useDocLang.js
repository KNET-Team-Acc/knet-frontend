import { useSyncExternalStore } from "react";

/* Idioma activo de la página (<html lang>, lo cambia applyLang() del motor): "es" | "en" */
const read = () => (document.documentElement.lang === "en" ? "en" : "es");
function subscribe(fn) {
  const mo = new MutationObserver(fn);
  mo.observe(document.documentElement, { attributes: true, attributeFilter: ["lang"] });
  return () => mo.disconnect();
}
export const useDocLang = () => useSyncExternalStore(subscribe, read, () => "es");
