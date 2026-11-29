import Icon from "@/components/ui/Icon";
import EngineHtml from "./EngineHtml";
import EvDayBar from "./EvDayBar";
import TabHead from "./TabHead";

/**
 * Pestaña «Mis eventos» como componente React (knet-frontend#54). La vista la calcula misEventosView() del motor.
 * - Vistas en JSX: «Mis inscripciones y meetups» (mine) e «Invitaciones» (invites).
 * - Islas del motor (islandHTML, recreadas en cada publicación con renderId): el recinto 3D (lienzo de startVenue),
 *   «Explorar próximos eventos» (mapa) y el panel de creador (organizer.js repinta partes del formulario en su sitio).
 * Acciones en el motor por delegación en #appPanel: data-meview, data-mestat/mejump, data-hxf, data-ne, data-inv,
 * data-sumopen/sumdl/svopen, data-act (evinfo, vnopen, evsave, goto) y el selector de evento y día.
 */
const Act = ({ act, v = "", cls = "pill-btn", children, ...rest }) => <button type="button" className={cls} data-act={act} data-v={v} {...rest}>{children}</button>;

function Segments({ view, seg }) {
  const b = (k, icon, label, extra = {}) => (
    <button type="button" role="tab" className="me-seg-b" data-meview={k} aria-selected={view === k} {...extra}><Icon name={icon} />{label}{extra.children}</button>
  );
  return (
    <div className="me-seg" role="tablist" aria-label="Vista de Mis eventos">
      {b("mine", "calendar", "Mis inscripciones y meetups")}
      {b("venue", "layers", "Recinto")}
      {b("explore", "map", "Explorar próximos eventos")}
      <button type="button" role="tab" className="me-seg-b" id="invTab" data-meview="invites" aria-selected={view === "invites"} aria-label={seg.inv.aria}>
        <Icon name="users" />{seg.inv.label}{seg.inv.n ? <span className="app-tab-dot inv me-seg-n tabular" aria-hidden="true">{seg.inv.n}</span> : null}
      </button>
      {seg.org ? b("creator", "pen", seg.orgLabel, { id: "orgTab" }) : null}
    </div>
  );
}

const Row = ({ icon, title, sub, children }) => (
  <li className="ms-row"><span className="ms-ic"><Icon name={icon} /></span><div className="min-w-0"><b>{title}</b><span>{sub}</span></div>{children}</li>
);

function Stats({ stats }) {
  const p = stats.panel;
  return (
    <>
      <div className="gf-stats ms-tiles" role="group" aria-label="Resumen de lo que tienes agendado">
        {stats.tiles.map((x) => (
          <button key={x.k} type="button" className={`ms-tile ${x.on ? "on" : ""}`} data-mestat={x.k} aria-expanded={x.on} aria-controls="meStatPanel">
            <b className="tabular">{x.n}</b><span>{x.label}</span><i className="ms-chev"><Icon name="arrow" /></i>
          </button>
        ))}
      </div>
      {p ? (
        <div className="ms-panel" id="meStatPanel" role="region" aria-label={p.title}>
          <div className="ms-panel-h"><div><b>{p.title}</b><p>{p.desc}</p></div><button type="button" className="ms-x" data-mestat={p.k} aria-label="Cerrar detalle"><Icon name="x" /></button></div>
          {p.rows.length ? (
            <>
              <ul className="ms-list">
                {p.rows.map((r, i) => (
                  <Row key={i} icon={r.icon} title={r.title} sub={r.sub}>{r.act ? <Act act={r.act.act} v={r.act.v} cls="btn btn-ghost btn-sm">{r.act.label}</Act> : null}</Row>
                ))}
              </ul>
              {p.more ? <p className="text-[12.5px] text-mute">{`Y ${p.more} más en tu historial.`}</p> : null}
            </>
          ) : p.empty === "evs"
            ? <p className="ms-empty">{"Aún no te has inscrito en ningún evento. "}<Act act="goto" v="eventos">{"Ver próximos eventos "}<Icon name="arrow" /></Act></p>
            : <p className="ms-empty">{p.empty}</p>}
          <div className="flex justify-end"><button type="button" className="pill-btn" data-mejump={p.jump}>{"Ir a la sección "}<Icon name="arrow" /></button></div>
        </div>
      ) : null}
    </>
  );
}

function SelEvent({ sel }) {
  if (!sel) {
    return (
      <article className="pcard">
        <div className="me-empty"><Icon name="calendar" /><span>Aún no te has inscrito en ningún evento.</span><Act act="goto" v="eventos">{"Ver próximos eventos "}<Icon name="arrow" /></Act></div>
      </article>
    );
  }
  return (
    <article className="pcard" id="selEvCard">
      <header className="pcard-h"><div><span className="pcard-k">{sel.kicker}</span><h2 className="pcard-t">{sel.name}</h2></div><span className="chip chip-emerald">{`${sel.aff}% afinidad`}</span></header>
      <div className="me-ev">
        <button type="button" className="me-ev-banner" data-act="evinfo" data-v={sel.id} aria-label={`Ver detalles de ${sel.name}`} dangerouslySetInnerHTML={{ __html: sel.bannerHTML }} />
        <div className="me-ev-body">
          <div className="me-meta">
            <span><Icon name="pin" />{sel.venue}</span><span><Icon name="calendar" />{sel.date}</span>
            {sel.formato ? <span><Icon name="layers" />{sel.formato}</span> : null}
          </div>
          <p className="text-[13.5px]" style={{ color: "var(--t-soft)" }}>{sel.desc}</p>
          <div className="me-actions">
            <Act act="vnopen" v={sel.id} cls="btn btn-ghost btn-sm"><Icon name="map" />Ver recinto</Act>
            <Act act="evinfo" v={sel.id} cls="btn btn-ghost btn-sm"><Icon name="file" />Ver detalles</Act>
            {sel.ended ? null : <Act act="evsave" v={sel.id} cls="btn btn-ghost btn-sm"><Icon name="x" />Cancelar inscripción</Act>}
            <EngineHtml html={sel.sumHTML} />
          </div>
        </div>
      </div>
      {!sel.day ? (
        <div className="sev-day"><div className="me-tip" style={{ marginTop: 0 }}><Icon name="clock" /><span>El organizador aún no ha publicado los días. Tu agenda aparecerá aquí cuando los confirme.</span></div></div>
      ) : (
        <div className="sev-day">
          <div className="sev-day-h"><b>{sel.day.title}</b><Act act="goto" v="agenda">{"Abrir agenda "}<Icon name="arrow" /></Act></div>
          <ol className="sev-list">
            {sel.day.list.map((x) => (
              <li key={x.id} className={x.ok ? "ok" : ""}>
                <span className="sev-tm mono tabular">{x.tm}</span>
                <span className="min-w-0"><b>{x.ttl}</b><small>{x.meta}</small></span>
                <span className={`chip ${x.ok ? "chip-emerald" : ""}`}>{x.ok ? <><Icon name="check" />Check-in</> : sel.ended ? "Sin check-in" : "Pendiente"}</span>
              </li>
            ))}
          </ol>
        </div>
      )}
    </article>
  );
}

function Activities({ act }) {
  if (!act) return null;
  const n = (act.exp ? 1 : 0) + act.cafes.length;
  return (
    <article className="pcard" id="actCard">
      <header className="pcard-h"><div><span className="pcard-k">{act.kicker}</span><h2 className="pcard-t">Actividades presenciales</h2></div><span className="chip chip-emerald tabular"><Icon name="users" />{n}</span></header>
      {act.exp ? (
        <div className="me-exp"><span className="me-exp-emo"><Icon name={act.exp.icon} /></span><div className="min-w-0"><div className="gf-ag-type">Experiencia presencial</div><div className="font-semibold text-[15px]">{act.exp.name}</div><div className="text-[13px] text-mute">{act.exp.desc}</div></div></div>
      ) : null}
      {act.cafes.map((c) => (
        <div key={c.n} className="me-exp"><span className="me-exp-emo"><Icon name="coffee" /></span><div className="min-w-0"><div className="gf-ag-type">Café de networking</div><div className="font-semibold text-[15px]">{`Café con ${c.name}`}</div><div className="me-meta" style={{ marginTop: 4 }}><span><Icon name="clock" />{c.txt}</span></div></div></div>
      ))}
      {n ? null : <div className="me-tip" style={{ marginTop: 0 }}><Icon name="info" /><span>{`${act.evName} aún no ha publicado actividades presenciales (talleres, deporte, gastronomía). Los cafés que confirmes con tus conexiones aparecerán aquí.`}</span></div>}
    </article>
  );
}

function MyEvents({ list }) {
  return (
    <article className="pcard ne-panel" id="myEventsCard">
      <header className="pcard-h"><div><span className="pcard-k">Organiza tu propio evento</span><h2 className="pcard-t">Eventos que creaste</h2></div>{list.length ? <span className="chip tabular"><Icon name="calendar" />{list.length}</span> : null}</header>
      <div className="ne-cta">
        <span className="ne-cta-ic"><Icon name="spark" /></span>
        <div className="min-w-0"><b>¿Tienes una idea para un meetup, taller o charla?</b><span>Propónla al equipo del Summit. Cuando la aprueben, podrás invitar a tu red.</span></div>
        <button type="button" className="btn btn-primary btn-sm" data-ne="new"><Icon name="spark" />Crear un evento</button>
      </div>
      {list.length ? (
        <div className="ne-list">
          {list.map((ev) => (
            <div key={ev.id} className={`ne-item ${ev.ok ? "ok" : "pend"}`}>
              <div className="ne-date"><b>{ev.day}</b><span>{ev.month}</span></div>
              <div className="min-w-0">
                <div className="flex flex-wrap gap-2 items-center">
                  {ev.ok ? <span className="chip chip-emerald"><Icon name="check" />Aprobado</span> : <span className="chip ne-wait"><span className="ne-spin" />En revisión</span>}
                  <span className="chip">{ev.type}</span>
                </div>
                <div className="font-display font-bold text-[17px] leading-snug" style={{ marginTop: 6 }}>{ev.name}</div>
                <div className="me-meta" style={{ marginTop: 4 }}><span><Icon name="calendar" />{ev.when}</span><span><Icon name="pin" />{ev.where}</span><span><Icon name="users" />{`Cupo ${ev.cap}`}</span></div>
                {ev.ok ? (
                  <div className="ne-inv">
                    {ev.invited ? (
                      <>
                        <span className="tabular"><b>{ev.confirmed}</b>{` confirmados · ${ev.invited} invitados`}</span>
                        <span className="ne-avs">{ev.avs.map((a) => <span key={a.n} className={`ne-av ${a.yes ? "yes" : ""}`} title={`${a.n} · ${a.yes ? "confirmó" : "invitación enviada"}`} style={{ "--h": a.hue }}>{a.initials}</span>)}</span>
                      </>
                    ) : <span className="text-mute">Aún no has invitado a nadie.</span>}
                  </div>
                ) : <p className="ne-note"><Icon name="clock" />Te notificaremos cuando sea aprobada. Mientras tanto no se pueden enviar invitaciones.</p>}
                <div className="me-actions" style={{ marginTop: 8 }}>
                  {ev.ok ? (
                    <>
                      {ev.canInvite ? <button type="button" className="btn btn-primary btn-sm" data-ne="invite" data-v={ev.id}><Icon name="users" />Invitar a mi red</button> : null}
                      <EngineHtml html={ev.sumHTML} />
                    </>
                  ) : (
                    <>
                      <button type="button" className="btn btn-ghost btn-sm" disabled title="Disponible cuando se apruebe"><Icon name="lock" />Invitar a mi red</button>
                      <button type="button" className="btn btn-ghost btn-sm" data-ne="cancel" data-v={ev.id}>Cancelar solicitud</button>
                    </>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>
      ) : null}
    </article>
  );
}

function History({ hx }) {
  return (
    <article className="pcard" id="historyCard">
      <header className="pcard-h"><div><span className="pcard-k">Eventos que ya terminaron</span><h2 className="pcard-t">Historial de eventos</h2></div><span className="chip tabular"><Icon name="clock" />{hx.total}</span></header>
      {hx.filters.length ? (
        <div className="hx-filter" role="group" aria-label="Filtrar historial por evento">
          {hx.filters.map((f) => (
            <button key={f.g} type="button" className={`hx-f ${hx.filter === f.g ? "on" : ""}`} data-hxf={f.g} aria-pressed={hx.filter === f.g}>{`${f.label} `}<span className="tabular">{f.n}</span></button>
          ))}
        </div>
      ) : null}
      {hx.items.length ? (
        <ul className="hx-list">
          {hx.items.map((h) => (
            <li key={h.id} className="hx">
              <div className="hx-date" aria-hidden="true"><b>{h.day}</b><span>{h.month}</span><i>{h.year}</i></div>
              <div className="hx-body">
                <div className="hx-tags"><span className="chip"><Icon name={h.icon} />{h.type}</span>{h.city ? <span className="chip chip-cyan"><Icon name="pin" />{h.city}</span> : null}</div>
                <h3 className="hx-title">{h.title}</h3>
                <div className="hx-ctx">{h.ctx}</div>
                <div className="hx-when"><Icon name="check" />{h.when}</div>
              </div>
              <div className="hx-acts">
                <button type="button" className="btn btn-primary btn-sm" data-sumopen={h.id}><Icon name="spark" />Ver resumen IA</button>
                <button type="button" className="btn btn-ghost btn-sm" data-sumdl={h.id} aria-label="Descargar resumen en PDF"><Icon name="file" />PDF</button>
                {h.rating !== null
                  ? <span className="chip sv-done"><Icon name="star" />{`${h.rating}/5`}</span>
                  : <button type="button" className="btn btn-emerald btn-sm" data-svopen={h.id}><Icon name="star" />{`Encuesta · +${hx.svXp} XP`}</button>}
              </div>
            </li>
          ))}
        </ul>
      ) : <div className="me-empty"><Icon name="clock" /><span>Cuando un evento, una sesión o un meetup termine, aparecerá aquí con la fecha de cierre y su resumen generado con IA.</span></div>}
    </article>
  );
}

function Mine({ mine }) {
  return (
    <div className="stack">
      <article className="pcard me-hero">
        <header className="pcard-h"><div><span className="pcard-k">Experiencia 03 · Mis eventos</span><h2 className="pcard-t">Todo lo que tienes agendado</h2><div className="text-mute text-[14px]">Elige un evento y un día para ver tu programa, tus actividades y tus resúmenes.</div></div></header>
        <Stats stats={mine.stats} />
      </article>
      <EvDayBar bar={mine.bar} />
      <SelEvent sel={mine.sel} />
      <Activities act={mine.activities} />
      <MyEvents list={mine.myEvents} />
      <History hx={mine.history} />
    </div>
  );
}

function Invites({ inv }) {
  const { text } = inv;
  return (
    <div className="stack">
      <article className="pcard inv-card" id="invitesCard" tabIndex={-1} aria-labelledby="invTitle">
        <header className="pcard-h">
          <div><span className="pcard-k">{text.kicker}</span><h2 className="pcard-t" id="invTitle">{text.title}</h2><div className="text-mute text-[14px]">{text.desc}</div></div>
          <span className={`chip tabular ${inv.n ? "chip-cyan" : ""}`}><Icon name="users" />{inv.chip}</span>
        </header>
        {inv.recv.length ? (
          <>
            <h3 className="inv-h">{text.recv}</h3>
            <ul className="ms-list">
              {inv.recv.map((r) => (
                <Row key={r.n} icon="coffee" title={r.name} sub={r.sub}>
                  <div className="me-actions">
                    <button type="button" className="btn btn-emerald btn-sm" data-inv="yes" data-n={r.n}><Icon name="check" />{text.accept}</button>
                    <button type="button" className="pill-btn" data-inv="no" data-n={r.n}>{text.decline}</button>
                    <button type="button" className="btn btn-ghost btn-sm" data-inv="chat" data-n={r.n}>{text.chat}</button>
                  </div>
                </Row>
              ))}
            </ul>
          </>
        ) : null}
        {inv.events.length ? (
          <>
            <h3 className="inv-h">{text.sent}</h3>
            <ul className="ms-list">
              {inv.events.map((e) => (
                <Row key={e.id} icon="calendar" title={e.name} sub={e.sub}><button type="button" className="btn btn-primary btn-sm" data-ne="invite" data-v={e.id}><Icon name="users" />{text.invite}</button></Row>
              ))}
            </ul>
          </>
        ) : null}
        {inv.recv.length || inv.events.length ? null : (
          <p className="ms-empty">{`${text.empty} `}<button type="button" className="pill-btn" data-ne="new">{`${text.newEv} `}<Icon name="arrow" /></button></p>
        )}
      </article>
    </div>
  );
}

export default function MisEventosTab({ view }) {
  return (
    <>
      <TabHead head={view.head} />
      <Segments view={view.view} seg={view.seg} />
      {view.islandHTML
        ? <EngineHtml key={`me-${view.renderId}`} html={view.islandHTML} />
        : view.invites ? <Invites inv={view.invites} /> : view.mine ? <Mine mine={view.mine} /> : null}
    </>
  );
}
