import { useLayoutEffect, useRef } from "react";
import Icon from "@/components/ui/Icon";
import EngineHtml from "./EngineHtml";
import TabHead from "./TabHead";

/**
 * Pestaña «Mi perfil» como componente React (knet-frontend#22). La vista la calcula el motor (perfilView() en
 * knetApp.js) y llega por el store (src/state/engineStore.js). Las acciones siguen en el motor y se disparan por
 * delegación en #appPanel con los mismos atributos que antes: data-act="pfedit|pfsave|pfcancel|revoke",
 * data-scope (cambio de permiso), data-legal y data-avedit. El editor de un dato (incluido el selector de
 * intereses, compartido con el onboarding) sigue siendo HTML del motor.
 */
const SOURCE_CHIP = {
  mcp: ["check", "chip chip-emerald", "Sincronizado"],
  manual: ["pen", "chip chip-accent", "Perfil manual"],
  mixed: ["pen", "chip chip-accent", "LinkedIn + manual"],
};

function Field({ row }) {
  if (row.editorHTML) return <EngineHtml html={row.editorHTML} />;
  return (
    <div className="kv-wrap">
      <div className="kv">
        <span className="kv-k">{row.label}</span>
        <span className="kv-v">{row.hidden ? "Oculto por ti" : row.value}</span>
        <span className="kv-act">
          <button type="button" className="kv-pen" data-act="pfedit" data-v={row.field} aria-label={`Editar ${row.label}`} title={`Editar ${row.label}`}>
            <Icon name="pen" />
          </button>
        </span>
      </div>
    </div>
  );
}

function PersonalData({ data }) {
  const [icon, cls, label] = SOURCE_CHIP[data.mode] || SOURCE_CHIP.mixed;
  return (
    <article className="pcard">
      <header className="pcard-h">
        <div><span className="pcard-k">Experiencia 01</span><h2 className="pcard-t">Mis datos personales</h2></div>
        <span className={cls}><Icon name={icon} />{label}</span>
      </header>
      <div className="kv-list">
        {data.rows.map((row) => <Field key={row.field} row={row} />)}
      </div>
    </article>
  );
}

/**
 * Interruptor de un permiso. No controlado a propósito: en un checkbox, React deriva onChange del clic y devuelve
 * la casilla a su valor anterior antes del evento change que escucha el motor, que leería el valor revertido.
 * El valor del motor se aplica con una ref (sin volver a montar el input, así no se pierde el foco).
 */
function ScopeSwitch({ scope }) {
  const ref = useRef(null);
  useLayoutEffect(() => { if (ref.current) ref.current.checked = scope.checked; }, [scope.checked]);
  return <input ref={ref} type="checkbox" role="switch" className="switch" id={`scope-${scope.key}`} data-scope={scope.key} defaultChecked={scope.checked} disabled={scope.disabled} />;
}

function Permissions({ perms }) {
  return (
    <article className="pcard perm-full">
      <header className="pcard-h">
        <div><span className="pcard-k">Privacidad</span><h2 className="pcard-t">Permisos MCP</h2></div>
        <span className="chip"><Icon name="shield" />Revocables</span>
      </header>
      <div className="grid gap-2">
        {perms.scopes.map((s) => (
          <label key={s.key} className="switch-row" htmlFor={`scope-${s.key}`}>
            <span><b className="font-semibold">{s.title}</b><span className="block text-mute text-[13px]">{s.hint}</span></span>
            {/* El motor guarda el cambio (evento change en #appPanel) y vuelve a publicar la vista */}
            <ScopeSwitch scope={s} />
          </label>
        ))}
      </div>
      <div className="resync">
        <span className="pcard-k" style={{ color: "var(--muted)" }}>Tus autorizaciones</span>
        <div className="grid gap-2">
          {perms.auths.length ? perms.auths.map((a) => (
            <div key={a.key} className="auth-row">
              <Icon name={a.icon} />
              <span><b>{a.title}</b><span className="block text-mute text-[12px]">{a.meta}</span></span>
            </div>
          )) : <div className="text-[13px] text-mute">No hay aceptaciones guardadas en este navegador.</div>}
        </div>
        <div className="flex flex-wrap gap-2">
          <a href="#privacidad" data-legal="privacidad" className="pill-btn"><Icon name="file" />Política de privacidad</a>
          <a href="#terminos" data-legal="terminos" className="pill-btn"><Icon name="file" />Términos</a>
          <button type="button" className="btn btn-ghost btn-sm danger" data-act="revoke" data-v=""><Icon name="x" />Revocar y borrar mis datos</button>
        </div>
      </div>
    </article>
  );
}

export default function ProfileTab({ view }) {
  return (
    <>
      <TabHead head={view.head} editAvatar />
      <div className="app-grid-2">
        <div className="stack"><PersonalData data={view.data} /></div>
        <div className="stack"><Permissions perms={view.perms} /></div>
      </div>
    </>
  );
}
