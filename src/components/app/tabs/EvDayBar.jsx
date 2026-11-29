import { useLayoutEffect, useRef } from "react";
import Icon from "@/components/ui/Icon";

/**
 * Selector superior de evento y día (el mismo que evDayBar() del motor), con los datos de evBarData(scope).
 * scope "main" = Agenda (y Mis eventos); "res" = Dossier, que admite «Todos mis eventos» y «Todos» los días.
 * El cambio lo atiende el motor por delegación (change en [data-evsel], clic en [data-evday]) y vuelve a publicar la vista.
 */
function EventSelect({ bar }) {
  // No controlado: el motor lee el valor en el change y repinta; aquí solo se sincroniza (sin perder el foco)
  const ref = useRef(null);
  useLayoutEffect(() => { if (ref.current) ref.current.value = bar.sel; }, [bar.sel]);
  return (
    <select ref={ref} className="input" data-evsel={bar.scope} aria-label="Elige un evento" defaultValue={bar.sel}>
      {bar.options.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}
    </select>
  );
}

export default function EvDayBar({ bar }) {
  if (!bar) return null;
  const ev = bar.ev;
  return (
    <section className="evbar" aria-label="Selector de evento y día">
      <div className="evbar-top">
        <label className="evbar-sel">
          <span className="evbar-k"><Icon name="calendar" />Evento</span>
          <span className="evbar-select"><EventSelect bar={bar} /></span>
        </label>
        <div className="evbar-meta">
          {ev ? (
            <>
              <span><Icon name="pin" />{ev.place}</span>
              <span><Icon name="calendar" />{ev.date}</span>
              {ev.ended ? <span className="chip sum-done"><Icon name="check" />Finalizado</span> : <span className="chip chip-cyan"><Icon name="clock" />{ev.when}</span>}
            </>
          ) : <span><Icon name="layers" />{bar.consolidated}</span>}
        </div>
      </div>
      {ev ? (
        <div className="evbar-days" role="tablist" aria-label={ev.daysAria}>
          {ev.days.map((d) => {
            const on = bar.day === d.i;
            return (
              <button key={d.i} type="button" role="tab" aria-selected={on} className={`evday ${on ? "on" : ""}`} data-evday={bar.scope} data-v={d.i}>
                <b>{d.label}</b><span>{d.sub}</span>{d.foot ? <i className="tabular">{d.foot}</i> : null}
              </button>
            );
          })}
        </div>
      ) : null}
    </section>
  );
}
