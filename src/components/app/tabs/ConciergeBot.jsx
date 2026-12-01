import { useId } from "react";

/**
 * Avatar del AI Concierge (knet-frontend#72): personaje de KNET en SVG. Cabeza redondeada sobre el degradado de la
 * marca (violeta #A100FF → azul #3D6BFF), visor oscuro con dos ojos cian que parpadean, antena con un destello
 * (✦ del lema) y un pequeño auricular. Se ve igual en fondo claro u oscuro porque lleva su propio fondo.
 * Ids de los degradados únicos por instancia (useId): en el chat hay uno por mensaje.
 */
export default function ConciergeBot({ size = 32, thinking = false }) {
  const uid = useId().replace(/:/g, "");
  const bg = `kb-bg-${uid}`, head = `kb-hd-${uid}`, eye = `kb-ey-${uid}`;
  return (
    <svg className={`kbot${thinking ? " is-thinking" : ""}`} viewBox="0 0 64 64" width={size} height={size} aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id={bg} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#A100FF" />
          <stop offset="1" stopColor="#3D6BFF" />
        </linearGradient>
        <linearGradient id={head} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#FFFFFF" />
          <stop offset="1" stopColor="#E4D9FF" />
        </linearGradient>
        <radialGradient id={eye} cx=".5" cy=".5" r=".5">
          <stop offset="0" stopColor="#E0FFFF" />
          <stop offset=".55" stopColor="#00F2FE" />
          <stop offset="1" stopColor="#00F2FE" stopOpacity="0" />
        </radialGradient>
      </defs>
      <circle cx="32" cy="32" r="32" fill={`url(#${bg})`} />
      <circle cx="32" cy="32" r="31" fill="none" stroke="#FFFFFF" strokeOpacity=".25" strokeWidth="2" />
      {/* Antena con el destello del lema */}
      <path d="M32 19 V13" stroke="#FFFFFF" strokeWidth="2.4" strokeLinecap="round" />
      <path className="kbot-spark" d="M32 4.5 L33.6 9.4 L38.5 11 L33.6 12.6 L32 17.5 L30.4 12.6 L25.5 11 L30.4 9.4 Z" fill="#FFFFFF" />
      {/* Auriculares */}
      <rect x="11.5" y="28" width="5" height="12" rx="2.5" fill="#FFFFFF" fillOpacity=".85" />
      <rect x="47.5" y="28" width="5" height="12" rx="2.5" fill="#FFFFFF" fillOpacity=".85" />
      {/* Cabeza y visor */}
      <rect x="15" y="19" width="34" height="30" rx="12" fill={`url(#${head})`} />
      <rect x="19.5" y="25.5" width="25" height="13" rx="6.5" fill="#160B2E" />
      <g className="kbot-eyes">
        <circle cx="26.5" cy="32" r="4.6" fill={`url(#${eye})`} />
        <circle cx="37.5" cy="32" r="4.6" fill={`url(#${eye})`} />
        <circle cx="26.5" cy="32" r="1.9" fill="#FFFFFF" />
        <circle cx="37.5" cy="32" r="1.9" fill="#FFFFFF" />
      </g>
      {/* Sonrisa */}
      <path d="M28 43.2 Q32 45.6 36 43.2" stroke="#7500C0" strokeWidth="2" strokeLinecap="round" fill="none" />
    </svg>
  );
}
