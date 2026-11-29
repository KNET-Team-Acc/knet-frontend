import Icon from "@/components/ui/Icon";
import TabHead from "./TabHead";

/**
 * Pestaña «Recompensas» como componente React (knet-frontend#54). La vista la calcula rewardsView() del motor.
 * Las acciones siguen en el motor por delegación en #appPanel: data-act="frameclaim|frameon|frameoff|itemclaim|itemon|itemoff".
 * El arte (tu cara con el marco, el avatar con el estilo) es SVG que arma el motor (avatarSVG / myFace). Se conserva #rewardsCard.
 * Las frases con valores van en un solo nodo de texto (plantilla) para que el traductor las reconozca.
 */
function Act({ act, id, cls, children }) {
  return <button type="button" className={cls} data-act={act} data-v={id}>{children}</button>;
}

function Reward({ r, xp, onLabel, claimHint }) {
  const prefix = r.kind === "frame" ? "frame" : "item";
  const state = r.got ? "got" : r.can ? "ready" : "locked";
  const aria = `${r.name}: ${r.got ? "reclamado" : r.can ? "listo para reclamar" : `te faltan ${r.missingRaw} XP`}`;
  return (
    <div className={`rw ${state} ${r.on ? "on" : ""}`} tabIndex={0} aria-label={aria}>
      {r.kind === "frame"
        ? <span className={`rw-av av-frame frame-${r.id}`} dangerouslySetInnerHTML={{ __html: r.artHTML }} />
        : <span className="rw-av rw-item" dangerouslySetInnerHTML={{ __html: r.artHTML }} />}
      <div className="rw-name">{r.name}</div>
      <div className="rw-meta">{r.got ? (r.on ? "Equipado" : "Reclamado") : r.can ? "¡Listo para reclamar!" : `${r.need} XP`}</div>
      {r.got ? null : <div className="xpbar" style={{ height: 6, width: "100%" }}><span style={{ width: `${r.pct}%` }} /></div>}
      <div className="rw-tip" role="tooltip">
        {r.got ? r.desc
          : r.can ? `Ya tienes ${xp} XP. ${r.desc}`
            : <>{"Te faltan "}<b>{`${r.missing} XP`}</b>{`. ${claimHint || r.desc}`}</>}
      </div>
      {r.got
        ? (r.on
          ? <Act act={`${prefix}off`} id={r.id} cls="btn btn-ghost btn-sm">Quitar</Act>
          : <Act act={`${prefix}on`} id={r.id} cls="btn btn-primary btn-sm">{onLabel}</Act>)
        : r.can
          ? <Act act={`${prefix}claim`} id={r.id} cls="btn btn-emerald btn-sm"><Icon name="star" />Reclamar</Act>
          : <button type="button" className="btn btn-ghost btn-sm" disabled><Icon name="lock" />Bloqueado</button>}
    </div>
  );
}

export default function RewardsTab({ view }) {
  const { head, xp, claimed, total, frames, hair, acc, hasAvatar } = view;
  return (
    <>
      <TabHead head={head} />
      <div className="stack">
        <article className="pcard" id="rewardsCard">
          <header className="pcard-h">
            <div><span className="pcard-k">Recompensas desbloqueables</span><h2 className="pcard-t">Marcos y estilos exclusivos para tu avatar</h2></div>
            <span className="chip chip-accent tabular"><Icon name="trophy" />{`${claimed}/${total} reclamados`}</span>
          </header>
          <p className="text-mute text-[14px]" style={{ marginTop: -6 }}>Acumula XP para reclamar marcos, peinados y accesorios que cambian tu avatar en todo KNET. Reclamar no gasta tu XP.</p>
          <div className="rw-grid">
            {frames.map((r) => <Reward key={r.id} r={r} xp={xp} onLabel="Equipar" claimHint="Completa misiones, inscríbete en eventos o conecta por QR." />)}
          </div>
          <div className="rw-extra" id="rwMore">
            <div><div className="rw-sec"><Icon name="spark" />Peinados exclusivos</div><div className="rw-grid">{hair.map((r) => <Reward key={r.id} r={r} xp={xp} onLabel="Usar" />)}</div></div>
            <div><div className="rw-sec"><Icon name="star" />Accesorios exclusivos</div><div className="rw-grid">{acc.map((r) => <Reward key={r.id} r={r} xp={xp} onLabel="Usar" />)}</div></div>
            <p className="text-[12.5px] text-mute">{`Lo que reclames también aparece en el editor de tu avatar, marcado con ★. ${hasAvatar ? "" : "Crea tu avatar para poder usarlo."}`}</p>
          </div>
        </article>
      </div>
    </>
  );
}
