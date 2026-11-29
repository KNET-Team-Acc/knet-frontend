import Icon from "@/components/ui/Icon";
import EngineHtml from "./EngineHtml";

/**
 * Cabecera de una pestaña del panel (la misma que tabHead() del motor): tu avatar, nivel y XP, y el título.
 * Los clics (data-goprofile, data-avedit) los atiende el motor por delegación en #appPanel. `action` = botón propio de la
 * pestaña junto al título (p. ej. «Escanear credencial» en Mi red).
 * Las frases van en un solo nodo de texto para que el traductor (src/lib/i18n) las reconozca.
 */
export default function TabHead({ head, editAvatar, action }) {
  const avatarBtn = (cls) => (
    <button type="button" className={cls} data-avedit="">
      <Icon name={head.hasAvatar ? "spark" : "users"} />
      {head.hasAvatar ? "Editar avatar" : "Crear avatar"}
    </button>
  );
  return (
    <header className="th">
      <div className="th-me-wrap">
        <button type="button" className="th-me" data-goprofile="" aria-label="Ir a Mi perfil">
          <EngineHtml as="span" html={head.avatarHTML} />
          <span className="th-id">
            <b>{head.name}</b>
            <span className="th-role">{`${head.role} · ${head.company}`}</span>
            <span className="th-lvl">
              <EngineHtml as="span" html={head.badgeHTML} />
              {`Nivel ${head.level} · ${head.levelName}`}
              <span className="th-xp-t tabular">{`${head.xp} XP`}</span>
            </span>
            <span className="th-xp"><i style={{ width: `${head.xpPct}%` }} /></span>
          </span>
        </button>
        {editAvatar ? avatarBtn("btn btn-ghost btn-sm") : null}
      </div>
      <div className="th-tab">
        <span className="th-n mono">{head.num}</span>
        <div className="min-w-0">
          <h1 className="th-t">{head.title}</h1>
          <p className="th-d">{head.desc}</p>
        </div>
        {action || null}
        {editAvatar ? avatarBtn("btn btn-ghost btn-sm th-edit-desk") : null}
      </div>
    </header>
  );
}
