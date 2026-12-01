import Icon from "@/components/ui/Icon";
import EngineHtml from "./EngineHtml";
import TabHead from "./TabHead";
import { AvProf } from "./PeerFace";

/**
 * Pestaña «Misiones» como componente React (knet-frontend#22). La vista la calcula questsView() del motor.
 * Las acciones siguen en el motor por delegación en #appPanel: data-act="mgo|flip|avedit|goto|expjoin|expno",
 * data-lbscope (ranking) y data-gm (misiones grupales). Se conservan los ids (#lbCard, #expCard, #groupCard,
 * #eventMissions) porque el motor y los enlaces internos los usan.
 * Las frases con valores van en un solo nodo de texto (plantilla) para que el traductor las reconozca.
 */
const tile = (bg, color, extra) => ({ width: 40, height: 40, background: bg, color, ...extra });

function LevelHero({ level }) {
  return (
    <section className="level-hero" aria-label="Nivel actual">
      <span className="pcard-k">Experiencia 02 · Misiones</span>
      <div className="lvl-ring" tabIndex={0} aria-describedby="lvlTip">
        <span className="lvl-tip" id="lvlTip" role="tooltip">
          {level.max
            ? <>{"Alcanzaste el nivel máximo: "}<b>{level.name}</b></>
            : <>{"Te faltan "}<b>{`${level.toNext} XP`}</b>{` para el nivel ${level.next} · ${level.nextName}`}</>}
        </span>
        <svg viewBox="0 0 120 120" width="168" height="168" aria-hidden="true">
          <defs>
            <linearGradient id="ringApp" x1="0" y1="0" x2="1" y2="1"><stop stopColor="#10B981" /><stop offset=".55" stopColor="#3D6BFF" /><stop offset="1" stopColor="#BE82FF" /></linearGradient>
          </defs>
          <circle cx="60" cy="60" r="52" stroke="rgba(255,255,255,.07)" strokeWidth="9" fill="none" />
          <circle cx="60" cy="60" r="52" stroke="url(#ringApp)" strokeWidth="9" fill="none" strokeLinecap="round" strokeDasharray="326.7" strokeDashoffset={level.offset}
            transform="rotate(-90 60 60)" style={{ transition: "stroke-dashoffset .8s cubic-bezier(.2,.8,.2,1)" }} />
        </svg>
        <div className="ring-c">
          <div className="font-display font-extrabold" style={{ fontSize: 40, lineHeight: 1 }}>{level.lvl}</div>
          <div className="mono text-[11px] text-mute">NIVEL</div>
        </div>
      </div>
      <div className="lvl-id">
        <EngineHtml as="span" html={level.badgeHTML} />
        <div className="min-w-0" style={{ textAlign: "left" }}>
          <div className="font-display font-bold text-lg">{level.name}</div>
          <div className="text-mute text-sm tabular">{`${level.xp} XP · ${level.max ? "nivel máximo" : `faltan ${level.toNext} para nivel ${level.next}`}`}</div>
        </div>
      </div>
      <ol className="lvl-path" aria-label="Ruta de niveles">
        {level.path.map((p) => (
          <li key={p.n} className={`${p.got ? "got" : ""} ${p.cur ? "cur" : ""}`} tabIndex={0}>
            <EngineHtml as="span" html={p.badgeHTML} />
            <span>{p.name}</span>
            <span className="lvl-path-tip" role="tooltip">{p.tip}</span>
          </li>
        ))}
      </ol>
    </section>
  );
}

function Badges({ badges }) {
  return (
    <article className="pcard">
      <header className="pcard-h">
        <div><span className="pcard-k">Colección</span><h2 className="pcard-t">Insignias</h2></div>
        <span className="mono text-[13px] text-mute tabular">{`${badges.got}/${badges.total}`}</span>
      </header>
      <p className="text-mute text-[13px]" style={{ marginTop: -8 }}>Pasa el cursor o toca una insignia para ver qué te falta.</p>
      <div className="flip-grid">
        {badges.items.map((x) => (
          // El motor alterna la clase «flipped» directamente: className no cambia mientras la insignia no cambie de estado
          <button key={x.n} type="button" className={`flip ${x.ok ? "is-ok" : "is-locked"}`} data-act="flip" aria-label={`${x.n}: ${x.ok ? "obtenida. " + x.got : "bloqueada. " + x.need}`}>
            <span className="flip-in" aria-hidden="true">
              <span className="flip-face flip-front">
                <span className="ico-tile" style={{ width: 40, height: 40, borderRadius: "50%", ...(x.ok ? { background: "rgba(16,185,129,.16)", color: "var(--t-emerald)" } : { background: "rgba(var(--w-rgb),.06)", color: "var(--muted)" }) }}>
                  <Icon name={x.ok ? x.i : "lock"} />
                </span>
                <span className="font-semibold leading-tight">{x.n}</span>
                <span className={`text-[11px] ${x.ok ? "" : "text-mute"}`} style={x.ok ? { color: "var(--t-emerald)" } : undefined}>{x.ok ? "Obtenida" : "Bloqueada"}</span>
              </span>
              <span className="flip-face flip-back">
                <span className="mono text-[10px] uppercase tracking-[.12em]" style={{ color: x.ok ? "var(--t-emerald)" : "var(--t-lilac)" }}>{x.ok ? "Cómo la ganaste" : "Te falta"}</span>
                <span className="text-[12.5px] leading-snug">{x.ok ? x.got : x.need}</span>
              </span>
            </span>
          </button>
        ))}
      </div>
    </article>
  );
}

function Mission({ icon, title, sub, done, children, cls = "", tileStyle }) {
  return (
    <div className={`mission ${cls} ${done ? "done" : ""}`}>
      <span className="ico-tile" style={tileStyle || tile("rgba(61,107,255,.1)", "var(--t-blue)")}>{icon}</span>
      <div className="min-w-0">
        <div className="font-semibold text-[14px] leading-snug">{title}</div>
        {sub}
      </div>
      {children}
    </div>
  );
}

/* Misión verificable (knet-frontend#71): no hay «Completar»; «Ir» lleva a la acción y la misión se completa sola
   cuando el motor ve la evidencia (check-in, pregunta, calificación, café o conexión). cur/need = avance real. */
function MissionAct({ x, m }) {
  if (x.done) return <span className="chip chip-emerald"><Icon name="check" />{m.doneLabel}</span>;
  return (
    <div className="mis-act">
      {x.need > 1 ? <span className="chip mis-prog" role="status" aria-label={`${m.progAria} ${x.cur}/${x.need}`}>{`${x.cur}/${x.need}`}</span> : null}
      {x.go ? <button type="button" className="btn btn-primary btn-sm" data-act="mgo" data-v={x.id} aria-label={x.goAria}>{m.goLabel}<Icon name="arrow" /></button> : null}
    </div>
  );
}

function Missions({ m, exp }) {
  const sub = (text) => <div className="text-[12px] text-mute">{text}</div>;
  return (
    <article className="pcard">
      <header className="pcard-h">
        <div><span className="pcard-k">En vivo</span><h2 className="pcard-t">Misiones activas</h2></div>
        <span className="chip chip-emerald tabular">{`${m.done}/${m.total} completadas`}</span>
      </header>
      <div className="grid gap-3">
        {m.active.length ? m.active.map((x) => (
          <Mission key={x.id} icon={<Icon name={x.icon} />} title={x.title} sub={sub(`${x.sub} · +${x.xp} XP`)}>
            <MissionAct x={x} m={m} />
          </Mission>
        )) : <div className="dempty"><Icon name="trophy" />{" Completaste todas las misiones de la temporada. Nuevas misiones se abren en el siguiente bloque."}</div>}
      </div>
      {m.event.length ? (
        <>
          <div className="mono text-[11px] uppercase tracking-[.12em] text-mute" style={{ marginTop: 4 }}>{m.evLabel}</div>
          <div className="grid gap-3" id="eventMissions">
            {m.event.map((x) => (
              <Mission key={x.id} done={x.done} icon={<Icon name={x.icon} />} title={x.title} sub={sub(`${x.sub} · +${x.xp} XP`)}>
                <MissionAct x={x} m={m} />
              </Mission>
            ))}
          </div>
        </>
      ) : null}
      <div className="mono text-[11px] uppercase tracking-[.12em] text-mute" style={{ marginTop: 4 }}>Misiones especiales</div>
      <div className="grid gap-3">
        <Mission cls="special" done={m.avatar.done} tileStyle={tile("rgba(161,0,255,.16)", "var(--t-lilac)")}
          icon={m.avatar.done ? <EngineHtml as="span" html={m.avatar.html} /> : <Icon name="users" />} title="Crea tu avatar del Summit"
          sub={<div className={`text-[12px] ${m.avatar.done ? "" : "text-mute"}`} style={m.avatar.done ? { color: "var(--t-emerald)" } : undefined}>{m.avatar.done ? "Completada · +50 XP" : "Personalización · +50 XP"}</div>}>
          <button type="button" className={m.avatar.done ? "btn btn-ghost btn-sm" : "btn btn-emerald btn-sm"} data-act="avedit" data-v="">{m.avatar.done ? "Editar" : "Crear"}</button>
        </Mission>
        {exp ? (
          <Mission cls="exp-mission special" done={!!exp.cur} tileStyle={tile("rgba(251,146,60,.14)", "var(--t-orange)", { fontSize: 19 })}
            icon={<Icon name={exp.cur ? exp.cur.ic : "ticket"} />} title="Inscríbete en una experiencia presencial (arte, cocina, deporte)"
            sub={<div className={`text-[12px] ${exp.cur ? "" : "text-mute"}`} style={exp.cur ? { color: "var(--t-emerald)" } : undefined}>{exp.cur ? `Inscrito: ${exp.cur.name} · ${exp.cur.time}` : `Elige una actividad · +${exp.xp} XP`}</div>}>
            <button type="button" className={exp.cur ? "btn btn-ghost btn-sm" : "btn btn-primary btn-sm"} data-act="goto" data-v="quests:expCard">{exp.cur ? "Ver" : "Elegir"}</button>
          </Mission>
        ) : null}
      </div>
    </article>
  );
}

function Leaderboard({ b }) {
  return (
    <article className="pcard" id="lbCard">
      <header className="pcard-h">
        <div><span className="pcard-k">{b.evName}</span><h2 className="pcard-t">Ranking de asistentes</h2></div>
        <span className="chip chip-accent">{b.chip}</span>
      </header>
      {b.seg ? (
        <div className="me-seg lb-seg" role="tablist" aria-label={b.aria}>
          {b.tabs.map(([k, ic, label]) => (
            <button key={k} type="button" role="tab" className="me-seg-b" data-lbscope={k} aria-selected={b.scope === k}><Icon name={ic} />{label}</button>
          ))}
        </div>
      ) : null}
      <div className="grid gap-1" role="list">
        {b.rows.map((r) => (
          <div key={`${r.pos}-${r.n}-${r.me}`} className={`lb-row ${r.me ? "me" : ""}`} role="listitem">
            <span className="lb-pos tabular">{`#${r.pos}`}</span>
            <span className={`min-w-0 ${r.me ? "font-semibold" : ""}`}>
              {r.k ? <button type="button" className="lb-who" data-avprof={r.k} aria-label={r.label} title={r.label}>{r.n}</button> : `${r.n} `}
              <span className="text-mute text-[12px] font-normal">{`· ${r.lv}`}</span>
            </span>
            <span className={`mono tabular text-[13px] ${r.me ? "" : "text-mute"}`}>{`${r.x} XP`}</span>
          </div>
        ))}
      </div>
      {!b.empty ? null : b.empty.kind === "msg" ? <p className="att-empty" role="status">{b.empty.text}</p>
        : b.empty.kind === "conns" ? (
          <div className="conn-empty" style={{ marginTop: 12 }}>
            <Icon name="users" />
            <div><b>{b.empty.title}</b><p className="text-mute text-[14px]">{b.empty.text}</p>
              <button type="button" className="btn btn-ghost btn-sm" data-act="goto" data-v="red:attendeesCard">{b.empty.go}</button></div>
          </div>
        ) : (
          <div className="conn-empty" style={{ marginTop: 12 }}>
            <Icon name="trophy" />
            <div><b>El ranking se llena con asistentes reales</b><p className="text-mute text-[14px]">Cuando más personas de tu evento sumen XP, verás aquí tu posición. Mientras tanto, cada misión y cada conexión suma a tu nivel.</p></div>
          </div>
        )}
    </article>
  );
}

function Experiences({ exp }) {
  return (
    <article className="pcard" id="expCard">
      <header className="pcard-h">
        <div>
          <span className="pcard-k">{`Misión especial · ${exp.evName}`}</span>
          <h2 className="pcard-t">Experiencias presenciales</h2>
          <div className="text-mute text-[14px]">
            {exp.cur ? <>{"Estás inscrito en "}<b>{exp.cur.name}</b>{". Puedes cambiarla cuando quieras."}</> : `Elige una actividad de arte, cocina o deporte y suma +${exp.xp} XP.`}
          </div>
        </div>
        <span className={`chip ${exp.cur ? "chip-emerald" : ""} tabular`}><Icon name="users" />{exp.cur ? "1/1" : "0/1"}</span>
      </header>
      <div className="xp-wrap">
        <ul className="xp-grid">
          {exp.items.map((e) => (
            <li key={e.id} className={`xp-card ${e.on ? "on" : ""} ${e.ask ? "ask" : ""}`}>
              <div className="xp-head">
                <span className="xp-ic" aria-hidden="true"><Icon name={e.ic} /></span>
                {e.on ? <span className="chip chip-emerald"><Icon name="check" />Inscrito</span> : exp.joined ? null : <span className="chip chip-accent">{`+${exp.xp} XP`}</span>}
              </div>
              <h3 className="xp-title">{e.name}</h3>
              <p className="xp-desc">{e.desc}</p>
              <ul className="xp-meta"><li><Icon name="clock" /><span>{e.time}</span></li><li><Icon name="pin" /><span>{e.where}</span></li></ul>
              <div className="xp-foot">
                {e.on ? <span className="xp-mine"><Icon name="check" />Es tu actividad</span>
                  : <button type="button" className={`btn ${exp.cur ? "btn-ghost" : "btn-primary"} btn-sm`} data-act="expjoin" data-v={e.id}><Icon name={exp.cur ? "shuffle" : "arrow"} />{exp.cur ? "Cambiar a esta" : "Inscribirme"}</button>}
              </div>
            </li>
          ))}
        </ul>
        {exp.confirm ? (
          <div className="exp-confirm" role="alertdialog" aria-label="Confirmar cambio de actividad">
            <Icon name="info" />
            <span>{"¿Estás seguro de cambiar "}<b>{exp.confirm.from}</b>{" por "}<b>{exp.confirm.to}</b>{"? Liberarás tu cupo en la actividad actual."}</span>
            <span className="exp-confirm-btns">
              <button type="button" className="btn btn-ghost btn-sm" data-act="expno">Cancelar</button>
              <button type="button" className="btn btn-primary btn-sm" data-act="expjoin" data-v={exp.confirm.toId} data-confirm="1">Sí, cambiar</button>
            </span>
          </div>
        ) : null}
      </div>
    </article>
  );
}

/* Avance real de la misión grupal (knet-frontend#70): miembros que completaron / objetivo, 0–100 % */
function GroupProgress({ p }) {
  return (
    <div className="gm-prog" data-pct={p.pct}>
      <div className="gm-prog-top"><span>{p.label}</span><b className="tabular">{`${p.pct}%`}</b></div>
      <div className="scorebar" role="progressbar" aria-label={p.aria} aria-valuemin={0} aria-valuemax={100} aria-valuenow={p.pct} aria-valuetext={`${p.pct}%`}>
        <span style={{ width: `${p.pct}%`, transition: "width .5s ease" }} />
      </div>
    </div>
  );
}

function GroupMission({ g }) {
  const c = g.cand, other = g.other ? <button type="button" className="btn btn-ghost btn-sm" data-gm="next" data-v={g.id}><Icon name="shuffle" />Otra sugerencia</button> : null;
  const status = g.status === "done" ? <span className="chip chip-emerald"><Icon name="check" />{`Completada con ${g.withFirst}`}</span>
    : g.mineDone ? <span className="chip chip-cyan gm-wait"><Icon name="clock" />{g.waitPeer}</span>
    : g.status === "active" ? <span className="chip chip-cyan"><Icon name="users" />{`En curso con ${g.withFirst}`}</span>
    : g.status === "invited" ? <span className="chip"><Icon name="clock" />{`Esperando a ${g.withFirst}…`}</span> : null;
  const actions = g.status === "done" || g.mineDone ? null
    : g.status === "active" ? <button type="button" className="btn btn-emerald btn-sm" data-gm="done" data-v={g.id}><Icon name="check" />{`Marcar completada · +${g.xp} XP`}</button>
    : g.status === "invited" ? <button type="button" className="btn btn-ghost btn-sm" data-gm="cancel" data-v={g.id}>Cancelar invitación</button>
    : c.conn ? <><button type="button" className="btn btn-primary btn-sm" data-gm="invite" data-v={g.id} data-n={c.n}><Icon name="users" />{`Invitar a ${c.first}`}</button>{other}</>
    : c.pending ? <><span className="chip gm-pend"><Icon name="clock" />{`Solicitud enviada a ${c.first}`}</span>{other}</>
    : <><button type="button" className="btn btn-primary btn-sm" data-gm="connect" data-n={c.n}><Icon name="handshake" />{`Conectar con ${c.first}`}</button>{other}</>;
  return (
    <li className={`gm2 ${g.status === "done" ? "done" : ""}`}>
      <div className="gm2-head">
        <span className="gm2-ic"><Icon name={g.ico} /></span>
        <div className="gm2-meta"><span>{g.sub}</span><span className="gm2-xp tabular">{`+${g.xp} XP`}</span></div>
      </div>
      <h3 className="gm2-title">{g.title}</h3>
      {status ? <div>{status}</div> : null}
      <GroupProgress p={g.progress} />
      {g.status === "done" ? <p className="gm2-done"><Icon name="trophy" />{`Misión cumplida. Sumaste +${g.xp} XP con ${g.withName}.`}</p> : (
        <div className="gm-sug">
          <span className="gm-k">{g.hasWith ? "Tu compañero" : c.conn ? "Mejor conexión para esta misión" : "Te sugerimos conectar con"}</span>
          <div className="gm-p">
            <AvProf av={c.av} cls="gf-av" style={{ "--h": c.av.hue }} />
            <div className="min-w-0">
              <div className="gm-name"><span>{c.name}</span><span className="gf-aff tabular" data-aff={c.aff} title={c.affLabel}>{`${c.aff}%`}</span></div>
              <div className="gm-role">{c.role}</div>
            </div>
          </div>
          <p className="gm-why"><Icon name="spark" /><span>{c.why}</span></p>
        </div>
      )}
      {actions ? <div className="gm-actions">{actions}</div> : null}
    </li>
  );
}

function Groups({ groups }) {
  return (
    <article className="pcard" id="groupCard">
      <header className="pcard-h">
        <div><span className="pcard-k">Juega en equipo</span><h2 className="pcard-t">Misiones grupales</h2></div>
        <span className="chip chip-cyan tabular"><Icon name="users" />{`${groups.done}/${groups.total}`}</span>
      </header>
      {groups.noConn ? <div className="gm-note"><Icon name="info" /><span>Aún no tienes conexiones. Te sugerimos con quién conectar primero para cada misión.</span></div> : null}
      <div className="gm-wrap"><ul className="gm-grid">{groups.items.map((g) => <GroupMission key={g.id} g={g} />)}</ul></div>
    </article>
  );
}

export default function QuestsTab({ view }) {
  return (
    <>
      <TabHead head={view.head} />
      <div className="stack">
        <div className="app-grid-q">
          <div className="stack"><LevelHero level={view.level} /><Badges badges={view.badges} /></div>
          <div className="stack"><Missions m={view.missions} exp={view.exp} /><Leaderboard b={view.board} /></div>
        </div>
        {view.exp ? <Experiences exp={view.exp} /> : null}
        <Groups groups={view.groups} />
      </div>
    </>
  );
}
