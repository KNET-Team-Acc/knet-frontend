import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import SimulatorPreview from "@/components/landing/SimulatorPreview";
import { IND, IND_INTERESTS } from "@/data/industries.js";
import { EVENTS, EV_INFO } from "@/data/events.js";
import { INTEREST_EN } from "@/data/interests.js";
import { LEVELS } from "@/data/gamification.js";
import { level, sEsc, simInterests, simRank, st, SIM_MAX_INTS, SIM_OBJ } from "@/lib/landing/simulator.js";
import { useDocLang } from "@/lib/landing/useDocLang.js";
import { toast } from "@/lib/ui/toast.js";

/**
 * Vista previa de tu evento (#demo, dentro del ancla #simulador; knet-frontend#22, rediseño en #63):
 * industria + objetivo + intereses → los eventos reales del catálogo (src/data/events.js) ordenados por afinidad,
 * cada uno con su propio porcentaje (simRank no repite valores), y el detalle del evento elegido
 * (formato, misiones de ejemplo y un concierge que responde con los datos del catálogo).
 * Lógica pura en src/lib/landing/simulator.js; textos con clave sim.* en I18N (src/data/navigation.js),
 * en el idioma de <html lang>. EVENTS lo completa el motor con GET /api/events: se relee en cada cambio
 * y cada vez que la sección entra en pantalla.
 */
const intLabel = (lang, x) => (lang === "en" && INTEREST_EN[x]) || x;

export default function SimulatorSection() {
  const lang = useDocLang();
  const t = useCallback((k, ...a) => st(lang, k, ...a), [lang]);
  const [ind, setInd] = useState("tech");
  const [obj, setObj] = useState("negocios");
  const [ints, setInts] = useState(() => IND_INTERESTS.tech.slice());
  const [gen, setGen] = useState(0);              // cada cambio vuelve a leer el catálogo
  const [selId, setSelId] = useState(null);       // evento abierto en el detalle (null = el más afín)
  const [view, setView] = useState("evento");
  const [xp, setXp] = useState(0);
  const [done, setDone] = useState(() => new Set());
  const secRef = useRef(null);

  useEffect(() => {
    const el = secRef.current; if (!el || typeof IntersectionObserver === "undefined") return undefined;
    const io = new IntersectionObserver((es) => { if (es.some((e) => e.isIntersecting)) setGen((g) => g + 1); });
    io.observe(el);
    return () => io.disconnect();
  }, []);

  // eslint-disable-next-line react-hooks/exhaustive-deps -- gen: el catálogo (EVENTS) cambia fuera de React
  const list = useMemo(() => simRank(EVENTS, { ind, obj, interests: ints }), [ind, obj, ints, gen]);
  // eslint-disable-next-line react-hooks/exhaustive-deps -- gen: ídem
  const options = useMemo(() => simInterests(EVENTS, ind), [ind, gen]);

  const pickInd = (k) => { setInd(k); setInts(IND_INTERESTS[k] ? IND_INTERESTS[k].slice() : []); setSelId(null); setGen((g) => g + 1); };
  const pickObj = (v) => { setObj(v); setSelId(null); setGen((g) => g + 1); };
  const toggleInt = (x) => {
    setInts((cur) => (cur.includes(x) ? cur.filter((y) => y !== x) : cur.length >= SIM_MAX_INTS ? cur : cur.concat(x)));
    setSelId(null); setGen((g) => g + 1);
  };
  const pickEvent = (id) => { setSelId(id); setView("evento"); };

  const complete = (id, ttl, gain, rect, host) => {
    const before = level(xp), after = level(xp + gain);
    setDone((s) => new Set(s).add(id)); setXp((v) => v + gain);
    toast(`<b>Misión completada</b> · ${sEsc(ttl)}<div class="mono text-[color:var(--t-emerald)] text-[13px]">+${gain} XP</div>`);
    if (after > before) setTimeout(() => toast(`<b>¡Subiste a Nivel ${after}!</b> · ${LEVELS[Math.min(after - 1, LEVELS.length - 1)]}`, "trophy"), 500);
    return { x: rect.left - host.left, y: rect.top - host.top - 8 };
  };

  return (
    <section className="band" id="demo" ref={secRef}>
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
                  <button key={k} type="button" className="ind-btn" aria-pressed={k === ind} data-ind={k} onClick={() => pickInd(k)}>
                    <span className="t">{v.label}</span>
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
            <fieldset>
              <legend className="w-full flex items-center justify-between gap-3 mb-3">
                <span className="mono text-[12px] uppercase tracking-[.12em] text-mute">{t("sim.ints")}</span>
                <span className="mono text-[12px] text-mute tabular" id="simIntsCount">{t("sim.intsHint", ints.length, SIM_MAX_INTS)}</span>
              </legend>
              <div className="flex flex-wrap gap-2" id="simInts">
                {options.map((x) => {
                  const on = ints.includes(x);
                  return (
                    <button key={x} type="button" className="sim-int" aria-pressed={on} data-int={x}
                      disabled={!on && ints.length >= SIM_MAX_INTS} onClick={() => toggleInt(x)}>{intLabel(lang, x)}</button>
                  );
                })}
              </div>
            </fieldset>
          </div>
          {/* Eventos ordenados por afinidad + detalle del elegido */}
          <SimulatorPreview t={t} lang={lang} list={list} selId={selId} onPick={pickEvent} intLabel={(x) => intLabel(lang, x)}
            evInfo={EV_INFO} obj={obj} view={view} setView={setView} xp={xp} done={done} onComplete={complete} />
        </div>
      </div>
    </section>
  );
}
