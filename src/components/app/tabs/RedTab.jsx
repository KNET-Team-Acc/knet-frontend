import Icon from "@/components/ui/Icon";
import EngineHtml from "./EngineHtml";
import TabHead from "./TabHead";

/**
 * Pestaña «Mi red» como componente React (knet-frontend#54). La vista la calcula redView() del motor.
 *
 * Islas del motor (HTML que el motor sigue animando en su sitio; se recrean en cada publicación con `renderId`, como
 * hacía la plantilla): el grafo (#networkCard, lienzo de startGraph) y la credencial QR (#qrCard, que renuevan
 * startQrTimer/paintQr). Las secciones de solicitudes recibidas/enviadas y los botones de cada match se comparten con
 * los modales del motor (Mis conexiones y perfil), así que llegan como HTML (EngineHtml).
 *
 * Acciones en el motor por delegación en #appPanel: data-act (person, chat, qrcam/qrscan, goto…), data-crm/cyes/cno/
 * cmsg/cprof/cgo (Mis conexiones), data-inacc/indec, data-attconn/attcancel/attcard (directorio: la tarjeta abre el perfil)
 * y data-avprof (avatar → perfil).
 * Se conservan #networkCard, #qrCard, #connsCard, #matchesCard y #attendeesCard (enlaces internos y E2E).
 */

/* Cara de la persona (knet-frontend#68): foto subida › avatar de su cuenta (SVG del motor) › iniciales */
const faceCls = (av) => (av.photo ? " has-photo" : av.avatarHTML ? " has-photo has-avatar" : "") + (av.frame ? ` av-frame frame-${av.frame}` : ""); // marco equipado
function Face({ av }) {
  if (av.photo) return <img className="peer-photo" src={av.photo} alt="" decoding="async" loading="lazy" />;
  if (av.avatarHTML) return <EngineHtml html={av.avatarHTML} />;
  return av.initials;
}

/* Avatar que abre el perfil de la persona */
function AvProf({ av, cls, style }) {
  return (
    <button type="button" className={`${cls}${faceCls(av)} av-prof`} data-avprof={av.n} aria-label={av.label} title={av.label} style={style}>
      <Face av={av} />
    </button>
  );
}

function Conns({ conns }) {
  const { items } = conns;
  return (
    <article className="pcard" id="connsCard">
      <header className="pcard-h">
        <div><span className="pcard-k">Tu red en el Summit</span><h2 className="pcard-t" tabIndex={-1}>{"Mis conexiones "}<span className="text-mute tabular">{`(${items.length})`}</span></h2></div>
      </header>
      <EngineHtml html={conns.inboundHTML} />
      <EngineHtml html={conns.sentHTML} />
      {items.length ? (
        <>
          <ul className="cc-grid">
            {items.map((c) => (
              <li key={c.n} className={`cc ${c.ask ? "ask" : ""}`}>
                <div className="cc-top">
                  <AvProf av={c.av} cls="conn-av cc-av" style={{ "--h": c.av.hue }} />
                  <div className="min-w-0"><div className="cc-name"><span>{c.name}</span>{c.aff ? <span className="gf-aff">{`${c.aff}%`}</span> : null}</div><div className="cc-role">{c.role}</div></div>
                  {c.ask ? null : <button type="button" className="cc-x" data-crm={c.n} aria-label={`Remover a ${c.name}`} title="Remover conexión"><Icon name="x" /></button>}
                </div>
                <div className="cc-via"><Icon name={c.viaQr ? "qr" : "link"} /><span>{c.via}</span></div>
                {c.ask ? (
                  <div className="cc-ask">
                    <span className="conn-q">{`¿Remover a ${c.first}?`}</span>
                    <div className="cc-acts"><button type="button" className="btn btn-ghost btn-sm" data-cno="">Cancelar</button><button type="button" className="btn btn-sm conn-del" data-cyes={c.n}>Sí, remover</button></div>
                  </div>
                ) : (
                  <div className={`cc-acts ${c.match ? "" : "one"}`}>
                    <button type="button" className="btn btn-ghost btn-sm" data-cmsg={c.n}><Icon name="msg" /><span>Mensaje</span></button>
                    {c.match ? <button type="button" className="btn btn-ghost btn-sm" data-cprof={c.n}><Icon name="users" /><span>Ver perfil</span></button> : null}
                  </div>
                )}
              </li>
            ))}
          </ul>
          <p className="text-[12.5px] text-mute">Al remover una conexión, deja de aparecer en tu red y se cierra el chat. Tus XP no cambian y podrás volver a conectar cuando quieras.</p>
        </>
      ) : (
        <>
          <div className="conn-empty"><Icon name="users" /><div><b>Aún no tienes conexiones</b><p className="text-mute text-[14px]">Envía solicitudes a tus matches sugeridos o conecta escaneando un QR.</p></div></div>
          <div className="flex justify-end"><button type="button" className="btn btn-primary btn-sm" data-cgo=""><Icon name="users" />Ver matches sugeridos</button></div>
        </>
      )}
    </article>
  );
}

function Matches({ matches }) {
  return (
    <section className="red-sec" id="matchesCard" aria-labelledby="redMatchT">
      <div className="red-sec-h"><h2 id="redMatchT" className="red-k">Matches sugeridos</h2><span className="red-link" style={{ border: 0 }}>Calculados con tu rol, industria, intereses y agenda</span></div>
      {!matches.any ? (
        <div className="conn-empty"><Icon name="users" /><div><b>Aún no hay matches en tu evento</b>
          <p className="text-mute text-[14px]">KNET solo te sugiere asistentes reales. Cuando más personas se inscriban en tus eventos, verás aquí a quién te conviene conocer y por qué. Mientras tanto, escanea la credencial QR de quien conozcas en persona.</p>
          <div className="flex flex-wrap gap-2" style={{ marginTop: 10 }}><button type="button" className="pill-btn" data-act="goto" data-v="eventos"><Icon name="map" />Explorar eventos</button></div>
        </div></div>
      ) : matches.items.length ? (
        <div className="red-mgrid">
          {matches.items.map((m) => (
            <article key={m.n} className="rm">
              <div className="rm-top">
                <AvProf av={m.av} cls="avatar rm-av" style={{ background: m.bg }} />
                <div className="min-w-0 flex-1"><div className="rm-name">{m.name}</div><div className="rm-role">{m.role}</div></div>
                <div className="rm-aff"><b className="tabular">{`${m.aff}%`}</b><span>Afinidad</span></div>
              </div>
              <p className="rm-why">{m.why}</p>
              <div className="mcard-actions"><EngineHtml html={m.actionsHTML} /><button type="button" className="btn btn-ghost btn-sm" data-act="person" data-v={m.n}>Detalle</button></div>
            </article>
          ))}
        </div>
      ) : (
        <div className="conn-empty"><Icon name="check" /><div><b>Ya conectaste con todos tus matches sugeridos</b>
          <p className="text-mute text-[14px]">Te avisaremos cuando la IA encuentre a alguien nuevo con alta afinidad. Mientras tanto, puedes escanear credenciales para sumar contactos.</p></div></div>
      )}
    </section>
  );
}

function AttendeeActs({ a, text }) {
  if (a.state === "conn") return <><span className="chip chip-emerald"><Icon name="check" />{text.connected}</span>{a.canChat ? <button type="button" className="btn btn-ghost btn-sm" data-act="chat" data-v={a.n}><Icon name="msg" />{text.chat}</button> : null}</>;
  if (a.state === "in") return <><button type="button" className="btn btn-emerald btn-sm" data-inacc={a.n}><Icon name="check" />{text.accept}</button><button type="button" className="btn btn-ghost btn-sm" data-indec={a.n}>{text.decline}</button></>;
  if (a.state === "out") return <><span className="chip chip-cyan"><span className="pend-dot" />{text.pending}</span><button type="button" className="pill-btn" data-attcancel={a.n} aria-label={a.cancelAria}>{text.cancel}</button></>;
  return <button type="button" className="btn btn-primary btn-sm" data-attconn={a.userId} aria-label={a.connectAria}><Icon name="handshake" />{text.connect}</button>;
}

function Attendees({ att }) {
  return (
    <section className="pcard att-card" id="attendeesCard" aria-labelledby="attTitle">
      <header className="pcard-h">
        <div><span className="pcard-k">{att.kicker}</span><h2 className="pcard-t" id="attTitle">{att.title}</h2><div className="text-mute text-[14px]">{att.lede}</div></div>
        {att.count !== null ? <span className="chip tabular"><Icon name="users" />{att.count}</span> : null}
      </header>
      {att.status ? <p className="att-empty" role={att.loading ? "status" : undefined}>{att.status}</p> : (
        <ul className="att-grid">
          {att.items.map((a) => (
            <li key={a.n} className="att" data-attcard={a.n}>
              <div className="att-top">
                <AvProf av={a.av} cls="conn-av cc-av" style={{ "--h": a.hue }} />
                <div className="min-w-0"><div className="cc-name"><span>{a.name}</span></div><div className="cc-role">{a.role}</div></div>
              </div>
              {a.common.length || a.rest.length ? (
                <div className="att-ints">
                  {a.common.map((x) => <span key={x} className="chip chip-accent"><Icon name="check" />{x}</span>)}
                  {a.rest.map((x) => <span key={x} className="chip">{x}</span>)}
                </div>
              ) : null}
              {a.why ? <div className="att-why">{a.why}</div> : null}
              <div className="att-acts"><AttendeeActs a={a} text={att.text} /></div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

export default function RedTab({ view }) {
  const { head, renderId, scanAct, networkHTML, credHTML, chips, conns, matches, attendees } = view;
  const scan = <button type="button" className="btn btn-primary btn-sm th-act" data-act={scanAct} data-v=""><Icon name="qr" />Escanear credencial</button>;
  return (
    <>
      <TabHead head={head} action={scan} />
      <div className="stack red-view">
        <div className="red-grid">
          <div className="stack">
            <EngineHtml key={`net-${renderId}`} html={networkHTML} />
            {chips.length ? (
              <div className="red-chips" aria-label="Accesos rápidos a tus matches">
                {chips.map((c) => <button key={c.n} type="button" className="red-chip" data-act="person" data-v={c.n}>{c.name}</button>)}
              </div>
            ) : null}
          </div>
          <div className="stack">
            <EngineHtml key={`qr-${renderId}`} html={credHTML} />
            <Conns conns={conns} />
          </div>
        </div>
        <Matches matches={matches} />
        {attendees ? <Attendees att={attendees} /> : null}
      </div>
    </>
  );
}
