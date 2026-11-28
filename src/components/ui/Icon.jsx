import { P } from "@/data/icons.js";

/** Ícono de línea (24×24): el mismo SVG que pinta svg(nombre) en el motor */
export default function Icon({ name }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={P[name] || P.spark} />
    </svg>
  );
}
