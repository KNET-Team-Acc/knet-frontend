import EngineHtml from "./EngineHtml";

/**
 * Cara de otra persona (knet-frontend#68, #70): foto subida › avatar de su cuenta (SVG del motor) › iniciales.
 * `av` = avData() del motor: { n, initials, label, photo, avatarHTML, frame, hue }.
 * La usan «Mi red» (RedTab) y «Mejor conexión para esta misión» (QuestsTab).
 */
export const faceCls = (av) => (av.photo ? " has-photo" : av.avatarHTML ? " has-photo has-avatar" : "") + (av.frame ? ` av-frame frame-${av.frame}` : ""); // marco equipado

export function Face({ av }) {
  if (av.photo) return <img className="peer-photo" src={av.photo} alt="" decoding="async" loading="lazy" />;
  if (av.avatarHTML) return <EngineHtml html={av.avatarHTML} />;
  return av.initials;
}

/* Avatar que abre el perfil de la persona (data-avprof lo atiende el motor) */
export function AvProf({ av, cls, style }) {
  return (
    <button type="button" className={`${cls}${faceCls(av)} av-prof`} data-avprof={av.n} aria-label={av.label} title={av.label} style={style}>
      <Face av={av} />
    </button>
  );
}
