import { useEffect, useRef, useState } from "react";
import Icon from "@/components/ui/Icon";
import { LEVELS } from "@/data/gamification.js";
import { evInitials, fmt, level, sEsc, simAnswer, simUrl, sp, SIM_M, SIM_OBJ, SIM_TAKE, SIM_VIEWS } from "@/lib/landing/simulator.js";

/**
 * Eventos sugeridos (datos reales del catálogo) y detalle del elegido (knet-frontend#22, rediseño en #63):
 * una tarjeta por evento con su afinidad (porcentajes distintos, de simRank) y los intereses en común;
 * debajo, la ficha del evento abierto con sus pestañas. El estado vive en SimulatorSection; aquí solo se pinta.
 * Los textos del catálogo van cada uno en su <span> para que el traductor en vivo los encuentre.
 */
const TAB_KEYS = { evento: "sim.tEvent", formato: "sim.tFormat", misiones: "sim.tMissions", concierge: "sim.tConcierge" };
const Card = ({ children }) => <div className="rounded-xl p-3 bg-white/[.035] border border-white/10 min-w-0">{children}</div>;
const Html = ({ as: Tag = "span", html, ...rest }) => <Tag {...rest} dangerouslySetInnerHTML={{ __html: html }} />;

function EventCard({ t, item, rank, open, onPick, intLabel }) {
  const { ev, a } = item;
  return (
    <button type="button" className="sim-ev" aria-pressed={open} data-sim-ev={ev.id} aria-label={t("sim.evAria", ev.name)} onClick={() => onPick(ev.id)}>
      <span className="sim-ev-rank mono" aria-hidden="true">{rank}</span>
      <span className="sim-ev-body">
        <span className="sim-ev-name"><span>{ev.name}</span></span>
        <span className="sim-ev-meta"><span>{ev.city}</span>{" · "}<span>{ev.date}</span></span>
        <span className="sim-ev-tags">
          {a.overlap.length
            ? a.overlap.slice(0, 3).map((x) => <span key={x} className="sim-ev-tag">{intLabel(x)}</span>)
            : <span className="sim-ev-none">{t("sim.noMatch")}</span>}
        </span>
      </span>
      <span className="sim-ev-score">
        {rank === 1 ? <span className="sim-ev-best">{t("sim.best")}</span> : null}
        <span className="sim-ev-pct mono tabular" data-sim-pct="" aria-label={t("sim.pctAria", ev.name, a.score)}>{`${a.score}%`}</span>
        <span className="sim-ev-bar" aria-hidden="true"><i style={{ width: `${a.score}%` }} /></span>
      </span>
    </button>
  );
}

export default function SimulatorPreview({ t, lang, list, selId, onPick, intLabel, evInfo, obj, view, setView, xp, done, onComplete }) {
  const cur = list.find((x) => x.ev.id === selId) || list[0], ev = cur && cur.ev, I = (ev && evInfo[ev.id]) || {};
  const tone = Array.isArray(I.tone) && I.tone.length === 2 ? I.tone : ["#A100FF", "#7500C0"];
  const lv = level(xp), into = xp % 500, pct = Math.round((into / 500) * 100);
  const hostRef = useRef(null);
  const [pops, setPops] = useState([]);
  const [chat, setChat] = useState([]); // [{ q, a | null }]
  const timers = useRef([]);
  useEffect(() => () => timers.current.forEach(clearTimeout), []);
  useEffect(() => { setChat([]); }, [ev?.id]); // el concierge vuelve a empezar con cada evento

  const finish = (e, id, ttl, gain) => {
    const pos = onComplete(id, ttl, gain, e.currentTarget.getBoundingClientRect(), hostRef.current.getBoundingClientRect());
    const pid = `${id}-${Date.now()}`;
    setPops((p) => p.concat({ pid, gain, ...pos }));
    timers.current.push(setTimeout(() => setPops((p) => p.filter((x) => x.pid !== pid)), 1200));
  };
  const askSim = (i, label) => {
    const at = Date.now();
    setChat((c) => c.concat({ at, q: label, a: null }));
    timers.current.push(setTimeout(() => setChat((c) => c.map((m) => (m.at === at ? { ...m, a: simAnswer(lang, list, ev && ev.id, evInfo, i) } : m))), 600));
  };

  const take = ev && (I.llevas || [])[SIM_TAKE[obj]];
  const src = ev ? simUrl(ev.url) : "";

  const panels = {
    evento: ev && (
      <>
        <p className="text-[14px] leading-relaxed"><span>{ev.desc}</span></p>
        <div className="flex flex-wrap gap-2">{(ev.tags || []).map((x) => <span key={x} className="chip">{intLabel(x)}</span>)}</div>
        <div className="text-[13px] text-mute flex items-center gap-1.5"><span className="ico flex-none" style={{ width: 14, height: 14 }}><Icon name="pin" /></span><span>{ev.venue}</span></div>
        {take ? (
          <div className="text-[13px] text-accentsoft flex gap-1.5 items-start"><span className="ico flex-none" style={{ width: 14, height: 14, marginTop: 3 }}><Icon name="spark" /></span>
            <Html html={t("sim.goal", sEsc(t(SIM_OBJ[obj]).toLowerCase()), sp(take))} /></div>
        ) : null}
      </>
    ),
    formato: ev && (
      <>
        {Array.isArray(I.formato) ? <div className="flex flex-wrap gap-2">{I.formato.map((x) => <span key={x} className="chip">{x}</span>)}</div> : null}
        {Array.isArray(I.agenda) ? I.agenda.map(([k, kind, x], i) => (
          <Card key={i}>
            <div className="flex flex-wrap items-center gap-2"><span className="chip">{k}</span>{kind ? <span className="text-[12px] text-mute">{kind}</span> : null}</div>
            <div className="font-semibold mt-1.5 leading-snug"><span>{x}</span></div>
          </Card>
        )) : null}
        {I.para ? <div><div className="mono text-[11px] uppercase tracking-[.12em] text-mute">{t("sim.for")}</div><p className="text-[14px] mt-1"><span>{I.para}</span></p></div> : null}
        <Html as="p" className="text-[12px] text-mute" data-sim-note="" html={t("sim.agendaNote")} />
      </>
    ),
    misiones: ev && (
      <>
        <div className="rounded-xl p-3" style={{ background: "rgba(16,185,129,.07)", border: "1px solid rgba(16,185,129,.3)" }}>
          <div className="flex justify-between items-center gap-3 mb-2 flex-wrap">
            <span className="font-semibold flex items-center gap-2 text-[14px]">
              <i className="ico" style={{ color: "var(--t-emerald)" }}><Icon name="trophy" /></i>
              <span id="lvlLabel">{`Nivel ${lv} · ${LEVELS[Math.min(lv - 1, LEVELS.length - 1)]}`}</span>
            </span>
            {" "}
            <span className="mono text-sm text-[color:var(--t-emerald)] tabular" id="xpLabel">{`${fmt(xp)} XP`}</span>
          </div>
          <div className="xpbar" role="progressbar" aria-label="Progreso de nivel" aria-valuemin="0" aria-valuemax="100" aria-valuenow={pct} id="xpBarWrap">
            <span id="xpBar" style={{ width: `${pct}%` }} />
          </div>
        </div>
        {SIM_M.map(([ic, tk, sk, gain], i) => {
          const id = `${ev.id}:${i}`, isDone = done.has(id), ttl = t(tk);
          return (
            <div key={id} className={`mission ${isDone ? "done" : ""}`} data-m={id}>
              <span className="ico-tile" style={isDone ? { width: 40, height: 40, background: "rgba(16,185,129,.18)", color: "var(--t-emerald)" } : { width: 40, height: 40, background: "rgba(61,107,255,.1)", color: "var(--t-blue)" }}><Icon name={isDone ? "check" : ic} /></span>
              <div className="min-w-0"><div className="font-semibold text-[14px] leading-snug">{ttl}</div><div className={`text-[12px] ${isDone ? "text-[color:var(--t-emerald)]" : "text-mute"}`}>{isDone ? t("sim.doneSub", gain) : `${t(sk)} · +${gain} XP`}</div></div>
              {isDone
                ? <span className="chip chip-emerald"><Icon name="check" />{t("sim.done")}</span>
                : <button className="btn btn-emerald btn-sm" data-xp={gain} data-id={id} data-t={ttl} onClick={(e) => finish(e, id, ttl, gain)}>{t("sim.complete")}</button>}
            </div>
          );
        })}
      </>
    ),
    concierge: ev && (
      <>
        <div className="grid gap-3" id="simChat">
          <Html as="div" className="bubble ai" html={t("sim.hello", sp(ev.name))} />
          {chat.map((m) => [
            <div key={m.at + "q"} className="bubble me">{m.q}</div>,
            m.a === null
              ? <div key={m.at + "a"} className="bubble ai"><span className="caret mono text-mute">{t("sim.thinking")}</span></div>
              : <Html key={m.at + "a"} as="div" className="bubble ai" html={m.a} />,
          ])}
        </div>
        <div className="flex flex-wrap gap-2">{["sim.q1", "sim.q2", "sim.q3"].map((q, i) => <button key={q} className="pill-btn" data-sq={i} onClick={() => askSim(i, t(q))}>{t(q)}</button>)}</div>
      </>
    ),
  };

  return (
    <div className="glass-deep rounded-[28px] p-5 sm:p-7 grid gap-5 min-w-0 relative" id="app" ref={hostRef}>
      <div>
        <div className="flex items-baseline justify-between gap-3 flex-wrap">
          <h3 className="font-display font-bold text-lg leading-tight">{t("sim.rankK")}</h3>
          <span className="text-[12px] text-mute">{t("sim.rankHint")}</span>
        </div>
        <div className="grid gap-2 mt-3" id="simEvents">
          {list.length
            ? list.map((item, i) => <EventCard key={item.ev.id} t={t} item={item} rank={i + 1} open={item === cur} onPick={onPick} intLabel={intLabel} />)
            : <p className="text-mute text-[14px]">{t("sim.empty")}</p>}
        </div>
      </div>
      {ev ? (
        <div className="sim-detail grid gap-4">
          <div className="flex items-start justify-between gap-4 flex-wrap">
            <div className="flex items-center gap-3 min-w-0">
              <div className="avatar" id="evTile" aria-hidden="true" style={{ background: `linear-gradient(135deg,${tone[0]},${tone[1]})`, width: "44px", height: "44px" }}>{evInitials(ev.name)}</div>
              <div className="min-w-0">
                <div className="font-display font-bold text-lg leading-tight" id="evName">{ev.name}</div>
                <div className="text-mute text-sm" id="evSub"><span>{ev.city}</span>{" · "}<span>{ev.date}</span></div>
              </div>
            </div>
            {" "}
            <a className="chip chip-cyan" id="evSrc" href={src || "#simulador"} target="_blank" rel="noopener noreferrer" hidden={!src} aria-label={src ? t("sim.sourceAria", ev.name) : undefined}>
              <i className="ico"><Icon name="link" /></i>
              <span>{t("sim.source")}</span>
            </a>
          </div>
          <div className="sim-tabs" role="tablist" aria-label={t("sim.tabsAria")}>
            {SIM_VIEWS.map((v) => (
              <button key={v} className="sim-tab" role="tab" aria-selected={view === v} data-view={v} id={`t-${v}`} onClick={() => setView(v)}>{t(TAB_KEYS[v])}</button>
            ))}
          </div>
          {SIM_VIEWS.map((v) => (
            <div key={v} id={`view-${v}`} className="grid gap-3" role="tabpanel" aria-labelledby={`t-${v}`} hidden={view !== v}>
              {panels[v]}
            </div>
          ))}
        </div>
      ) : null}
      {pops.map((p) => <span key={p.pid} className="xp-pop" style={{ left: `${p.x}px`, top: `${p.y}px` }}>{`+${p.gain} XP`}</span>)}
    </div>
  );
}
