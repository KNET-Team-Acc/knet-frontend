import Icon from "@/components/ui/Icon";
import EngineHtml from "./EngineHtml";
import EvDayBar from "./EvDayBar";
import TabHead from "./TabHead";

/**
 * Pestaña «Agenda» como componente React (knet-frontend#54). La vista la calcula agendaView() del motor.
 * Acciones en el motor por delegación en #appPanel: data-act="attend|nfcattend|sesq|goto|evinfo|evactive", los controles
 * del resumen (data-sumend/sumopen/sumdl, HTML de sumCtl) y el selector de evento y día. Se conservan #agendaCard y
 * [data-ses] (el Concierge enlaza y resalta una sesión).
 */
const Act = ({ act, v, cls = "pill-btn", children }) => <button type="button" className={cls} data-act={act} data-v={v}>{children}</button>;

function Empty() {
  return (
    <article className="pcard" id="agendaCard">
      <div className="me-empty">
        <Icon name="calendar" />
        <span>Aún no estás inscrito en ningún evento. Inscríbete y la IA armará tu agenda para cada día.</span>
        <Act act="goto" v="eventos">{"Explorar eventos "}<Icon name="arrow" /></Act>
      </div>
    </article>
  );
}

/* Evento inscrito sin días publicados: se puede explorar, pero aún no hay agenda ni check-in */
export function TbcCard({ tbc, id }) {
  return (
    <article className="pcard" id={id}>
      <header className="pcard-h">
        <div><span className="pcard-k">{tbc.kicker}</span><h2 className="pcard-t">{tbc.name}</h2></div>
        <span className="chip chip-cyan"><Icon name="clock" />Fecha por confirmar</span>
      </header>
      <div className="conn-empty">
        <Icon name="calendar" />
        <div>
          <b>El organizador aún no ha publicado los días</b>
          <p className="text-mute text-[14px]">{`Ya estás inscrito. Cuando ${tbc.org} confirme fechas y sede, la IA armará tu agenda por día y podrás hacer check-in en cada sesión.`}</p>
          <div className="flex flex-wrap gap-2" style={{ marginTop: 10 }}>
            <Act act="evinfo" v={tbc.evId}><Icon name="file" />Ver detalles</Act>
            {tbc.url ? <a href={tbc.url} target="_blank" rel="noopener noreferrer" className="pill-btn"><Icon name="link" />Sitio oficial</a> : null}
            {tbc.withDays
              ? <Act act="evactive" v={tbc.withDays}><Icon name="calendar" />Ir a un evento con agenda</Act>
              : <Act act="goto" v="eventos"><Icon name="map" />Explorar eventos</Act>}
          </div>
        </div>
      </div>
    </article>
  );
}

function Session({ x, ag }) {
  return (
    <div className={`agenda-item ${x.ok ? "is-done" : ""}`} data-ses={x.id} tabIndex={-1}>
      <div className="time tabular">{x.tm}</div>
      <div className="min-w-0">
        <div className="flex flex-wrap items-center gap-2">
          <span className="chip">{x.kind}</span>
          <span className="text-[12px] text-mute flex items-center gap-1"><span className="ico" style={{ width: 12, height: 12 }}><Icon name="pin" /></span>{x.room}</span>
        </div>
        <div className="font-semibold mt-1.5 leading-snug">{x.ttl}</div>
        {x.tags.length ? <div className="ses-tags" aria-label={ag.topicsAria}>{x.tags.map((y) => <span key={y} className="chip">{y}</span>)}</div> : null}
        <div className="text-[13px] text-accentsoft mt-1 flex gap-1.5 items-start"><span className="ico flex-none" style={{ width: 14, height: 14, marginTop: 3 }}><Icon name="spark" /></span><span>{x.why}</span></div>
        <div className="me-actions" style={{ marginTop: 10 }}>
          {x.ok
            ? <><span className="chip chip-emerald"><Icon name="check" />Asististe · +40 XP</span><EngineHtml html={x.sumHTML} /></>
            : ag.ended
              ? <span className="chip"><Icon name="lock" />No hiciste check-in</span>
              : <>
                <Act act="attend" v={x.id} cls="btn btn-emerald btn-sm"><Icon name="qr" />Check-in QR · +40 XP</Act>
                {ag.nfc ? <Act act="nfcattend" v={x.id} cls="btn btn-ghost btn-sm"><Icon name="nfc" />Check-in NFC</Act> : null}
              </>}
          {/* Pregunta en la sesión (knet-frontend#71): evidencia de las misiones «Haz una pregunta…» */}
          {x.ask ? <Act act="sesq" v={x.id} cls="btn btn-ghost btn-sm"><Icon name="msg" />{x.qn ? `${ag.askedLabel} · ${x.qn}` : ag.askLabel}</Act> : null}
        </div>
      </div>
    </div>
  );
}

function Agenda({ ag }) {
  return (
    <article className="pcard" id="agendaCard">
      <header className="pcard-h">
        <div>
          <span className="pcard-k">{ag.kicker}</span>
          <h2 className="pcard-t">{ag.name}</h2>
          <div className="text-mute text-[14px]">{ag.dateLine}</div>
        </div>
        <span className="chip chip-emerald tabular"><Icon name="check" />{`${ag.done}/${ag.total} check-ins`}</span>
      </header>
      <p className="text-mute text-[14px]" style={{ marginTop: -6 }}>{ag.lede}</p>
      {ag.hosted
        ? (ag.emptyHosted ? <div className="me-empty"><Icon name="calendar" /><span>{ag.emptyHosted}</span></div> : null)
        : (
          <p className="ai-note text-mute text-[13px] flex flex-wrap items-center gap-x-2 gap-y-1" data-ai-note="">
            <span className="ico" style={{ width: 14, height: 14 }}><Icon name="info" /></span>
            <span>Recomendación orientativa: la IA propone estas sesiones con los temas del evento; no son la agenda oficial. Confirma horarios y salas con el organizador.</span>
            {ag.url ? <a href={ag.url} target="_blank" rel="noopener noreferrer" className="ev-src"><Icon name="link" />Consultar la agenda oficial</a> : null}
          </p>
        )}
      <div className="grid gap-3">{ag.sessions.map((x) => <Session key={x.id} x={x} ag={ag} />)}</div>
      <div className="pcard-foot">
        <Icon name="users" />
        <span>{ag.foot}</span>
        <Act act="goto" v="red:matchesCard">{"Ver matches "}<Icon name="arrow" /></Act>
      </div>
    </article>
  );
}

export default function AgendaTab({ view }) {
  return (
    <>
      <TabHead head={view.head} />
      <div className="stack">
        {view.empty ? <Empty /> : (
          <>
            <EvDayBar bar={view.bar} />
            {view.tbc ? <TbcCard tbc={view.tbc} id="agendaCard" /> : <Agenda ag={view.agenda} />}
          </>
        )}
      </div>
    </>
  );
}
