/**
 * Objetivos verificables de las misiones (knet-frontend#71). Lógica pura: el motor arma los hechos desde `A`
 * (missionFacts) y decide cuándo completar una misión sola; el servidor repite la misma evaluación con su BD antes
 * de sumar la XP. Copia de knet-backend/src/lib/mission-goals.js: si cambias uno, cambia el otro.
 *
 * goal = { t, n?, slot?, day?, kind?, ev?, source?, attended? }
 *   checkin  → check-in en una sesión que cumpla el filtro
 *   question → pregunta enviada en una sesión que cumpla el filtro
 *   survey   → calificación de una sesión (attended: solo de una con check-in) o del evento (ev)
 *   coffee   → café aceptado o hecho
 *   conn     → conexión aceptada (source: "qr" = por escaneo)
 *   net      → conexión aceptada o café de ese evento (misiones «networking» del panel)
 * Filtro de sesión: slot (+ day, 0 por defecto) = sesión de la agenda curada del evento principal;
 * kind = tipo de sesión («Keynote»…); ev = evento. Si hay varios, deben cumplirse todos.
 *
 * facts = { mainEv, checkins, questions, surveys: [{ code, ev, kind }], coffees: [{ ev }], conns: [{ ev, source }] }
 */

export const GOAL_TYPES = ["checkin", "question", "survey", "coffee", "conn", "net"];

/* Tipo de misión del panel de eventos (tags[0]) → objetivo verificable */
export const EVENT_GOALS = {
  presencial: (ev) => ({ t: "checkin", ev }),
  networking: (ev) => ({ t: "net", ev }),
  contenido: (ev) => ({ t: "question", ev }),
  quiz: (ev) => ({ t: "survey", ev }),
};

/** Objetivo de una misión: el del catálogo o, en las del panel, el de su tipo. null = no verificable. */
export function goalOf(m) {
  if (!m) return null;
  if (m.goal && GOAL_TYPES.includes(m.goal.t)) return m.goal;
  const ev = m.eventId ?? m.event_id ?? m.ev;
  const make = m.kind === "event" && ev ? EVENT_GOALS[(m.tags || [])[0]] : null;
  return make ? make(ev) : null;
}

/** Código de la sesión de la agenda curada a la que apunta goal.slot */
export const slotCode = (goal, mainEv) => `${mainEv}:${goal.day ?? 0}:${goal.slot}`;

function sessionMatch(goal, x, mainEv) {
  if (goal.slot != null && x.code !== slotCode(goal, mainEv)) return false;
  if (goal.kind && x.kind !== goal.kind) return false;
  if (goal.ev && x.ev !== goal.ev) return false;
  return true;
}

/** Cuántas evidencias cuentan para el objetivo (sin tope) */
function count(goal, f) {
  const list = (k) => f[k] || [];
  switch (goal.t) {
    case "checkin": return list("checkins").filter((x) => sessionMatch(goal, x, f.mainEv)).length;
    case "question": return new Set(list("questions").filter((x) => sessionMatch(goal, x, f.mainEv)).map((x) => x.code)).size;
    case "survey": {
      const attended = new Set(list("checkins").map((x) => x.code));
      return list("surveys").filter((x) => {
        if (!x.code && (goal.slot != null || goal.kind || goal.attended || !goal.ev)) return false; // la del evento solo vale para «ev»
        if (goal.attended && !attended.has(x.code)) return false;
        return x.code ? sessionMatch(goal, x, f.mainEv) : x.ev === goal.ev;
      }).length;
    }
    case "coffee": return list("coffees").filter((x) => !goal.ev || x.ev === goal.ev).length;
    case "conn": return list("conns").filter((x) => (!goal.ev || x.ev === goal.ev) && (!goal.source || x.source === goal.source)).length;
    case "net": return list("conns").concat(list("coffees")).filter((x) => x.ev === goal.ev).length;
    default: return 0;
  }
}

/** ¿Se cumple el objetivo? → { met, cur, need } (cur con tope en need, para pintar «1/2») */
export function evaluate(goal, facts) {
  if (!goal || !GOAL_TYPES.includes(goal.t)) return { met: false, cur: 0, need: 1 };
  const need = Math.max(1, goal.n || 1);
  const cur = Math.min(need, count(goal, facts || {}));
  return { met: cur >= need, cur, need };
}

/**
 * A dónde lleva «Ir» de una misión: { view, ses?, ask? }.
 *   view "session" = la sesión `ses` en la Agenda (ask = abrir el modal de pregunta)
 *   view "agenda"  = la Agenda del evento activo (no hay una sesión que cumpla el filtro)
 *   view "survey"  = la encuesta `hid` pendiente de una sesión con check-in
 *   view "coffee" | "conn" | "scan" = Mi red (conexiones, directorio o escáner de credenciales)
 * ctx = { mainEv, sessions: [{ id, ev, kind }] (agenda del evento activo + agenda curada), attended, surveys: [{ hid, code, done }] }
 */
export function goTarget(goal, ctx = {}) {
  if (!goal) return { view: "agenda" };
  const sessions = ctx.sessions || [], attended = new Set(ctx.attended || []);
  const pick = () => {
    const ok = sessions.filter((x) => sessionMatch(goal, { code: x.id, ev: x.ev, kind: x.kind }, ctx.mainEv));
    return (goal.t === "checkin" ? ok.find((x) => !attended.has(x.id)) : null) || ok[0] || null;
  };
  switch (goal.t) {
    case "checkin": case "question": {
      const s = pick();
      return s ? { view: "session", ses: s.id, ask: goal.t === "question" } : { view: "agenda" };
    }
    case "survey": {
      const pend = (ctx.surveys || []).find((x) => !x.done && x.code && (!goal.attended || attended.has(x.code))
        && sessionMatch(goal, { code: x.code, ev: x.code.split(":")[0], kind: x.kind }, ctx.mainEv));
      if (pend) return { view: "survey", hid: pend.hid };
      const s = pick();
      return s ? { view: "session", ses: s.id, ask: false } : { view: "agenda" };
    }
    case "coffee": return { view: "coffee" };
    case "conn": return { view: goal.source === "qr" ? "scan" : "conn" };
    case "net": return { view: "conn" };
    default: return { view: "agenda" };
  }
}
