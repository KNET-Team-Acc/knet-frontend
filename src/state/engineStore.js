/**
 * Puente entre el motor de KNET (src/lib/engine/knetApp.js) y las pestañas del panel que ya son componentes
 * React (knet-frontend#22). El motor sigue siendo el dueño del estado (`A`) y de las acciones; en cada pintado
 * publica aquí la «vista» de la pestaña activa (datos ya calculados, sin HTML salvo piezas que siguen en el
 * motor, como el avatar o el editor de intereses) y React la pinta con useSyncExternalStore.
 *
 * publish() avisa a React con flushSync: varias acciones del motor (p. ej. «editar un dato») pintan y en el
 * mismo instante buscan un campo para darle el foco, así que el DOM tiene que estar listo al volver.
 */
import { useSyncExternalStore } from "react";
import { flushSync } from "react-dom";

const EMPTY = Object.freeze({ tab: null });
let view = EMPTY;
const subs = new Set();

const notify = () => subs.forEach((fn) => fn());

/** El motor publica la vista de la pestaña React activa ({ tab: null } = la pestaña la pinta el motor) */
export function publishView(next) {
  view = next || EMPTY;
  try { flushSync(notify); } catch { notify(); } // durante un render de React (no debería pasar), sin forzar
}

export const getView = () => view;
const subscribe = (fn) => { subs.add(fn); return () => subs.delete(fn); };

/** Vista publicada por el motor para las pestañas React */
export function useEngineView() {
  return useSyncExternalStore(subscribe, getView, getView);
}
