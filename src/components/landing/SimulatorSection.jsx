import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Icon from "@/components/ui/Icon";
import SimulatorPreview from "@/components/landing/SimulatorPreview";
import { IND } from "@/data/industries.js";
import { EVENTS, EV_INFO } from "@/data/events.js";
import { LEVELS } from "@/data/gamification.js";
import { level, sEsc, simRank, sp, st, SIM_OBJ } from "@/lib/landing/simulator.js";
import { useDocLang } from "@/lib/landing/useDocLang.js";
import { toast } from "@/lib/ui/toast.js";

/**
 * Vista previa de tu evento (#demo, knet-frontend#22: antes eran plantillas HTML del motor): industria + objetivo →
 * el evento real del catálogo más afín (src/data/events.js), su formato, misiones de ejemplo y un concierge que
 * responde con los datos del catálogo. Sin charlas, salas ni cargos inventados. Lógica pura en
 * src/lib/landing/simulator.js; textos con clave sim.* en I18N (src/data/navigation.js), en el idioma de <html lang>.
 * EVENTS es el catálogo que el motor completa con GET /api/events: se vuelve a leer en cada «Ver la vista previa».
 */
const reduceMotion = () => typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const wait = (ms) => new Promise((r) => setTimeout(r, reduceMotion() ? Math.min(ms, 60) : ms));

export default function SimulatorSection() {
  const lang = useDocLang();
  const t = useCallback((k, ...a) => st(lang, k, ...a), [lang]);
  const [ind, setInd] = useState("tech");
  const [obj, setObj] = useState("negocios");
  const [gen, setGen] = useState(0);              // cada generación vuelve a leer el catálogo
  const [busy, setBusy] = useState(false);
  const [skeleton, setSkeleton] = useState(false);
  const [lines, setLines] = useState([]);         // registro de cómo se armó: [{ k, args } | { ok: secs } | { empty: true }]
  const [view, setView] = useState("evento");
  const [xp, setXp] = useState(0);
  const [done, setDone] = useState(() => new Set());
  const busyRef = useRef(false), alive = useRef(true);
  useEffect(() => () => { alive.current = false; }, []);

  // eslint-disable-next-line react-hooks/exhaustive-deps -- gen: el catálogo (EVENTS) cambia fuera de React
  const list = useMemo(() => simRank(EVENTS, ind), [ind, gen]);

  const generate = useCallback(async (nextInd, instant = false) => {
    if (busyRef.current) return; busyRef.current = true; setBusy(true);
    const d = IND[nextInd], ranked = simRank(EVENTS, nextInd), top = ranked[0], w = instant ? 0 : 380, t0 = performance.now();
    setGen((g) => g + 1); setLines([]); if (!instant) setSkeleton(true);
    const add = async (l, ms = w) => { if (!alive.current) return; setLines((x) => x.concat(l)); if (ms) await wait(ms); };
    await add({ k: "sim.l1", args: [ranked.length] });
    await add({ k: "sim.l2", args: [sp(d.label), { obj: true }] });
    await add({ k: "sim.l3", args: [ranked.filter((x) => x.a.inInd).length] });
    if (top) await add({ k: "sim.l4", args: [sp(top.ev.name), top.a.score] });
    await add(top ? { ok: Math.max(0.1, (performance.now() - t0) / 1000) } : { empty: true }, 0);
    if (!alive.current) return;
    setSkeleton(false); busyRef.current = false; setBusy(false);
  }, []);

  useEffect(() => { generate("tech", true); }, [generate]);

  const pickInd = (k) => { if (busyRef.current) return; setInd(k); generate(k); };
  const pickObj = (v) => { setObj(v); if (!busyRef.current) generate(ind); };

  const complete = (id, ttl, gain, rect, host) => {
    const before = level(xp), after = level(xp + gain);
    setDone((s) => new Set(s).add(id)); setXp((v) => v + gain);
    toast(`<b>Misión completada</b> · ${sEsc(ttl)}<div class="mono text-[color:var(--t-emerald)] text-[13px]">+${gain} XP</div>`);
    if (after > before) setTimeout(() => toast(`<b>¡Subiste a Nivel ${after}!</b> · ${LEVELS[Math.min(after - 1, LEVELS.length - 1)]}`, "trophy"), 500);
    return { x: rect.left - host.left, y: rect.top - host.top - 8 };
  };

  const lineHtml = (l) => {
    if (l.empty) return `<span class="ok">${t("sim.empty")}</span><span class="caret"></span>`;
    if (l.ok) { const secs = l.ok.toFixed(1); return `<span class="ok">${t("sim.l5", lang === "es" ? secs.replace(".", ",") : secs)}</span><span class="caret"></span>`; }
    const args = l.args.map((a) => (a && a.obj ? sEsc(t(SIM_OBJ[obj]).toLowerCase()) : a));
    return `<span class="p">▸</span> ${t(l.k, ...args)}`;
  };

  return (
    <section className="band" id="demo">
      <div className="wrap">
        <div className="max-w-3xl">
          <span className="eyebrow">{t("sim.eyebrow")}</span>
          {" "}
          <h2 className="h2 mt-4">{t("sim.h2")}</h2>
          <p className="lede mt-5">{t("sim.lede")}</p>
        </div>
        <div className="grid lg:grid-cols-[.9fr_1.1fr] gap-6 mt-12 items-start" id="gamificacion">
          {/* Controles */}
          <div className="glass rounded-[24px] p-5 sm:p-7 grid gap-6 min-w-0">
            <fieldset>
              <legend className="mono text-[12px] uppercase tracking-[.12em] text-mute mb-3">{t("sim.ind")}</legend>
              <div className="grid grid-cols-2 gap-3" id="indGrid">
                {Object.entries(IND).map(([k, v]) => (
                  <button key={k} className="ind-btn" aria-pressed={k === ind} data-ind={k} onClick={() => pickInd(k)}>
                    <span className="t">{v.label}</span><span className="d">{v.desc}</span>
                  </button>
                ))}
              </div>
            </fieldset>
            <div>
              <label htmlFor="objSel" className="mono text-[12px] uppercase tracking-[.12em] text-mute block mb-3">{t("sim.obj")}</label>
              {" "}
              <select id="objSel" className="select" value={obj} onChange={(e) => pickObj(e.target.value)}>
                {Object.entries(SIM_OBJ).map(([v, k]) => <option key={v} value={v}>{t(k)}</option>)}
              </select>
            </div>
            {" "}
            <button className="btn btn-primary w-full" id="genBtn" disabled={busy} onClick={() => generate(ind)}>
              <i className="ico"><Icon name="spark" /></i>
              <span>{t("sim.gen")}</span>
            </button>
            {" "}
            <div>
              <div className="flex items-center justify-between mb-2">
                <span className="mono text-[12px] uppercase tracking-[.12em] text-mute">{t("sim.log")}</span>
                {" "}
                <span className={`chip ${busy ? "chip-accent" : "chip-emerald"}`} id="agentState"><Icon name={busy ? "spark" : "check"} />{t(busy ? "sim.busy" : "sim.ready")}</span>
              </div>
              <div className="console" id="console" aria-live="polite">
                {lines.map((l, i) => <div key={i} dangerouslySetInnerHTML={{ __html: lineHtml(l) }} />)}
              </div>
            </div>
          </div>
          {/* Vista previa del evento */}
          <SimulatorPreview t={t} lang={lang} list={list} evInfo={EV_INFO} ind={ind} obj={obj} view={view} setView={setView}
            skeleton={skeleton} xp={xp} done={done} onComplete={complete} genKey={gen} />
        </div>
      </div>
    </section>
  );
}
