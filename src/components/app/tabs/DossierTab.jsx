import { useLayoutEffect, useRef } from "react";
import Icon from "@/components/ui/Icon";
import { STEP_C } from "@/data/insights.js";
import EvDayBar from "./EvDayBar";
import TabHead from "./TabHead";

/**
 * Pestaña «Dossier» como componente React (knet-frontend#54). La vista la calcula dossierView() del motor.
 * Acciones en el motor por delegación en #appPanel: data-act="gen|dospdf|copy|goto|person|chat", el selector de evento
 * y día, las casillas del plan de 30 días (change en [data-action]) y eliminar/deshacer un ítem del plan (actdel/actundo). #copyFallback muestra el texto para copiar a
 * mano cuando el navegador bloquea el portapapeles (copyText).
 */
const Act = ({ act, v = "", cls = "pill-btn", children }) => <button type="button" className={cls} data-act={act} data-v={v}>{children}</button>;

function Col({ k, icon, title, sub, children }) {
  return (
    <section className="dcol" style={{ "--c": STEP_C[k][0], "--fg": STEP_C[k][1] }}>
      <header className="dcol-h">
        <span className="cyc-ico" style={{ width: 44, height: 44, borderRadius: 14 }}><Icon name={icon} /></span>
        <div><div className="font-display font-extrabold text-[18px] leading-tight">{title}</div><div className="text-[12px] text-mute">{sub}</div></div>
      </header>
      <div className="grid gap-2">{children}</div>
    </section>
  );
}

function Empty({ text, target, label }) {
  return <div className="dempty">{text}<div style={{ marginTop: 8 }}><Act act="goto" v={target}>{`${label} `}<Icon name="arrow" /></Act></div></div>;
}

/* Casilla del plan: no controlada (como ScopeSwitch de Mi perfil). El motor guarda el cambio y vuelve a publicar */
function PlanCheck({ item }) {
  const ref = useRef(null);
  useLayoutEffect(() => { if (ref.current) ref.current.checked = item.checked; }, [item.checked]);
  return (
    <div className="ditem dplan">
      <label className="dcheck" htmlFor={`da-${item.id}`}>
        <input ref={ref} type="checkbox" id={`da-${item.id}`} data-action={item.id} defaultChecked={item.checked} />
        <span>{item.text}</span>
      </label>
      {/* Eliminar (knet-frontend#73): lo atiende el motor (data-act="actdel") y ofrece «Deshacer» */}
      <button type="button" className="dplan-del" data-act="actdel" data-v={item.id} aria-label={item.delLabel} title={item.delLabel}><Icon name="trash" /></button>
    </div>
  );
}

export default function DossierTab({ view }) {
  const { head, bar, name, sub, scope, generated, when, copyText, stats, ai, events, insights, people, plan, planEmpty, undo } = view;
  return (
    <>
      <TabHead head={head} />
      <div className="stack">
        <EvDayBar bar={bar} />
        <article className="pcard">
          <header className="pcard-h">
            <div><span className="pcard-k">Experiencia 08 · Dossier</span><h2 className="pcard-t">{`Dossier de ${name}`}</h2><div className="text-mute text-[14px]">{sub}</div></div>
            <div className="flex flex-wrap gap-2 items-center">
              {generated ? <span className="chip chip-emerald"><Icon name="check" />{`Generado · ${when}`}</span> : <span className="chip"><Icon name="clock" />Borrador en vivo</span>}
              <Act act="gen" cls={generated ? "btn btn-ghost btn-sm" : "btn btn-primary btn-sm"}><Icon name="spark" /><span>{generated ? "Regenerar" : "Generar Dossier final"}</span></Act>
              {generated ? <Act act="dospdf" cls="btn btn-primary btn-sm"><Icon name="file" /><span>Descargar PDF</span></Act> : null}
              <Act act="copy" cls="btn btn-ghost btn-sm"><Icon name="file" />Copiar resumen</Act>
            </div>
          </header>
          <div className="stat-row">
            <div className="stat"><span className="stat-k">XP total</span><span className="stat-v tabular">{stats.xp}</span><span className="stat-s">{stats.level}</span></div>
            <div className="stat"><span className="stat-k">Sesiones</span><span className="stat-v tabular">{stats.sessions}<small>{`/${stats.planned}`}</small></span><span className="stat-s">con check-in</span></div>
            <div className="stat"><span className="stat-k">Conexiones</span><span className="stat-v tabular">{stats.conns}</span><span className="stat-s">con contexto</span></div>
            <div className="stat"><span className="stat-k">Plan</span><span className="stat-v tabular">{stats.done}<small>{`/${stats.acts}`}</small></span><span className="stat-s">acciones hechas</span></div>
          </div>
          <div id="copyFallback" hidden={!copyText}>
            {copyText ? (
              <>
                <label htmlFor="copyTa" className="text-[13px] text-mute">Tu navegador bloqueó el portapapeles. Selecciona y copia el texto:</label>
                <textarea id="copyTa" className="select" rows={8} readOnly value={copyText} style={{ marginTop: 8, fontFamily: "var(--f-mono)", fontSize: 12 }} />
              </>
            ) : null}
          </div>
        </article>
        {ai ? (
          <article className="pcard">
            <header className="pcard-h"><div><span className="pcard-k">Dossier · IA</span><h2 className="pcard-t">Resumen generado por IA</h2></div><span className="chip chip-accent"><Icon name="spark" />IA</span></header>
            <p className="text-[15px]">{ai.notes}</p>
            {ai.paraTi ? <p className="text-mute text-[14px]">{ai.paraTi}</p> : null}
          </article>
        ) : null}
        <div className="dgrid">
          <Col k="evento" icon="calendar" title="Evento" sub="Lo que viviste">
            {events.length ? events.map((x) => <div key={x.id} className="ditem">{x.ttl}<small>{x.meta}</small></div>)
              : <Empty text={`Aún no hay check-ins en ${scope}. Haz check-in desde tu Agenda IA.`} target="agenda" label="Ir a mi agenda" />}
          </Col>
          <Col k="insight" icon="bulb" title="Insight" sub="Lo que aprendiste">
            {insights.length ? insights.map((x) => <div key={x.text} className="ditem">{x.text}<small>{`Fuente: ${x.src}`}</small></div>)
              : <Empty text="Asiste a sesiones o pide un resumen al Concierge." target="concierge" label="Abrir Concierge" />}
          </Col>
          <Col k="conexion" icon="handshake" title="Conexión" sub="A quién conociste">
            {people.length ? people.map((x) => <Act key={x.n} act={x.act} v={x.n} cls="ditem ditem-btn">{x.name}<small>{x.small}</small></Act>)
              : <Empty text="Conecta con tus matches estratégicos." target="red:matchesCard" label="Ver matches" />}
          </Col>
          <Col k="accion" icon="bolt" title="Acción" sub="Plan de 30 días">
            {plan.map((a) => <PlanCheck key={a.id} item={a} />)}
            {planEmpty ? <div className="dempty">{planEmpty}</div> : null}
            {undo ? (
              <div className="ditem dundo" role="status">
                <span>{undo.text}</span>
                <Act act="actundo" v={undo.id} cls="pill-btn"><Icon name="undo" />{undo.btn}</Act>
              </div>
            ) : null}
          </Col>
        </div>
      </div>
    </>
  );
}
