/**
 * Pieza de HTML que sigue generando el motor (avatar SVG, insignia de nivel, editor de intereses compartido con el
 * onboarding). `display: contents` hace que el contenedor no afecte al diseño: su contenido se comporta como hijo
 * directo del padre (grid, flex). React no vuelve a tocar el interior mientras `html` no cambie, así que el motor
 * puede manejarlo (p. ej. el buscador del selector de intereses) sin pisarse con React.
 */
export default function EngineHtml({ html, as: Tag = "div" }) {
  return <Tag style={{ display: "contents" }} dangerouslySetInnerHTML={{ __html: html || "" }} />;
}
