import { useLayoutEffect, useRef } from "react";
import Icon from "@/components/ui/Icon";
import TabHead from "./TabHead";
import ConciergeBot from "./ConciergeBot";
import { P } from "@/data/icons.js";

/**
 * Pestaña «AI Concierge» como componente React (knet-frontend#54). La vista la calcula conciergeView() del motor;
 * ask() del motor agrega la pregunta, publica la vista con `typing` (formulario bloqueado) y la vuelve a publicar con
 * la respuesta. Las acciones siguen en el motor por delegación en #appPanel: el envío de #chatForm, data-act="ask"
 * (sugerencias), data-act="agses" (sesiones citadas) y los botones de las respuestas del Concierge local.
 * Se conservan #chatLog, #chatPills, #chatForm, #chatIn y #typing.
 * Avatares (knet-frontend#72): el usuario con su cara (meFace = foto › avatar › iniciales, HTML del motor) y el
 * Concierge con su personaje (ConciergeBot).
 */
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const arrow = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${P.arrow}"/></svg>`;

/* Contenido de una burbuja: etiqueta para lector de pantalla + HTML del mensaje (ya saneado por el motor: texto escapado,
   enlaces a sesiones y botones del Concierge local, que pueden ser <div>) + sesiones citadas. Una sola cadena para que
   el DOM quede igual que con la plantilla del motor. */
function bubbleHtml(m, text) {
  const cites = m.cites.length
    ? `<div class="cites"><span class="cites-k">${esc(text.cited)}</span><ul>${m.cites.map((x) => `<li><button type="button" class="cite-row" data-act="agses" data-v="${esc(x.id)}"><span class="mono tabular">${esc(x.tm)}</span><span class="min-w-0"><b>${esc(x.ttl)}</b><small>${esc(x.room)} · ${esc(text.toAgenda)}</small></span>${arrow}</button></li>`).join("")}</ul></div>`
    : "";
  return `<span class="sr-only">${esc(m.me ? text.you : text.bot)}: </span>${m.html}${cites}`;
}

export default function ConciergeTab({ view }) {
  const { head, messages, pills, typing, meFace, text, clear, rag, empty } = view;
  const logRef = useRef(null);
  // El último mensaje (o «escribiendo…») siempre a la vista
  useLayoutEffect(() => { const el = logRef.current; if (el) el.scrollTop = el.scrollHeight; }, [messages.length, typing]);
  return (
    <>
      <TabHead head={head} />
      <div className="stack concierge-solo">
        <article className="pcard concierge-card">
          <header className="pcard-h">
            <div><span className="pcard-k">Experiencia 05 · AI Concierge</span><h2 className="pcard-t">Tu asistente del Summit</h2></div>
            <div className="concierge-tools">
              <span className="chip chip-accent"><Icon name="bot" />{rag}</span>
              {/* «Nueva conversación»: el 1.er clic pide confirmar (clear.armed), el 2.º borra; deshabilitado con el chat limpio */}
              <button type="button" id="chatClear" className={`chat-clear${clear.armed ? " is-armed" : ""}`} data-act="chatclear"
                disabled={!clear.can} aria-label={clear.armed ? text.clearConfirmAria : text.clearAria} title={clear.armed ? text.clearConfirmAria : text.clearAria}>
                <Icon name={clear.armed ? "trash" : "refresh"} /><span>{clear.armed ? text.clearConfirm : text.clear}</span>
              </button>
            </div>
          </header>
          <div className="chat-log" id="chatLog" ref={logRef} aria-live="polite" aria-label={text.log} aria-busy={typing ? "true" : undefined}>
            {empty ? (
              <div className="msg msg-ai chat-empty" id="chatEmpty">
                <span className="msg-av msg-av-bot" aria-hidden="true"><ConciergeBot /></span>
                <div className="bubble ai">{empty}</div>
              </div>
            ) : null}
            {messages.map((m, i) => (
              <div key={i} className={`msg ${m.me ? "msg-me" : "msg-ai"}`}>
                {m.me
                  ? <span className="msg-av msg-av-me" aria-hidden="true" dangerouslySetInnerHTML={{ __html: meFace }} />
                  : <span className="msg-av msg-av-bot" aria-hidden="true"><ConciergeBot /></span>}
                <div className={`bubble ${m.me ? "me" : "ai"}`} dangerouslySetInnerHTML={{ __html: bubbleHtml(m, text) }} />
              </div>
            ))}
            {typing ? (
              <div className="msg msg-ai" id="typing">
                <span className="msg-av msg-av-bot" aria-hidden="true"><ConciergeBot thinking /></span>
                <div className="bubble ai typing" role="status"><span aria-hidden="true" /><span aria-hidden="true" /><span aria-hidden="true" /><span className="sr-only">{text.typing}</span></div>
              </div>
            ) : null}
          </div>
          <div className="chat-pills" id="chatPills" role="group" aria-label={text.sugAria}>
            {pills.map((p) => (
              <button key={p.v} type="button" className="pill-btn" data-act="ask" data-v={p.v} data-l={p.l !== p.v ? p.l : undefined} disabled={typing}>{p.l}</button>
            ))}
          </div>
          <form id="chatForm" className="chat-form" autoComplete="off">
            <label htmlFor="chatIn" className="sr-only">Pregunta al Concierge</label>
            <input id="chatIn" className="select" placeholder="Pregunta por tu agenda, matches, misiones…" maxLength={500} enterKeyHint="send" disabled={typing} />
            <button className="btn btn-primary btn-sm" type="submit" disabled={typing}><Icon name="arrow" /><span>Enviar</span></button>
          </form>
          <p className="text-[12px] text-mute" style={{ marginTop: -8 }}>No compartas datos sensibles (salud, creencias, datos financieros) en el chat.</p>
        </article>
      </div>
    </>
  );
}
