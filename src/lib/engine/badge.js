/**
 * Insignia de nivel estilo videojuego (SVG en texto): escudo con material por rango, estrella central, alas y
 * cinta en los rangos altos. La usan el motor (knetApp.js) y los componentes React de la landing.
 */
import { LEVELS, LVL_META } from "@/data/gamification.js";

let lbN = 0;
const starPts = (cx, cy, R, r) => Array.from({ length: 10 }, (_, i) => { const a = -Math.PI / 2 + i * Math.PI / 5, rr = i % 2 ? r : R; return `${(cx + Math.cos(a) * rr).toFixed(2)},${(cy + Math.sin(a) * rr).toFixed(2)}`; }).join(" ");
export function lvlBadge(n, size = 48, locked = false) {
  const k = Math.min(Math.max(n, 1), LVL_META.length), m = LVL_META[k - 1], id = "lb" + (lbN++);
  const SH = "M50 12 L77 21 Q80 49 72 65 Q63 81 50 89 Q37 81 28 65 Q20 49 23 21 Z";
  const g = (gid, [c1, c2], vert) => `<linearGradient id="${id}${gid}" x1="0" y1="0" x2="${vert ? 0 : 1}" y2="1"><stop stop-color="${c1}"/><stop offset="1" stop-color="${c2}"/></linearGradient>`;
  const feathers = (side) => [[48, 31, 30], [32, 36, 27], [16, 42, 23], [2, 48, 19]].map(([ang, ay, len]) => { const ax = side < 0 ? 33 : 67;
    return `<ellipse cx="${ax + side * len * .5}" cy="${ay}" rx="${len * .52}" ry="4.4" transform="rotate(${side < 0 ? ang : -ang} ${ax} ${ay})" fill="url(#${id}w)" stroke="rgba(10,7,16,.35)" stroke-width=".8"/>`; }).reverse().join("");
  const st = starPts(50, 49, 15.5, 6.6), half = starPts(50, 49, 15.5, 6.6).split(" ");
  const facets = half.filter((_, i) => i % 2 === 0).map((pt, i) => { const [x, y] = pt.split(","); const nx = half[(i * 2 + 1) % 10].split(","); return `<path d="M50 49 L${x} ${y} L${nx[0]} ${nx[1]} Z" fill="rgba(0,0,0,.18)"/>`; }).join("");
  return `<svg viewBox="0 0 100 100" width="${size}" height="${size}" class="lvl-badge ${locked ? "locked" : ""}" role="img" aria-label="Insignia de nivel ${k}: ${LEVELS[k - 1]}">
    <defs>${g("f", m.face)}${g("r", m.rim)}${g("s", m.star, true)}${m.wings ? g("w", m.wings) : ""}${m.ribbon ? g("b", m.ribbon, true) : ""}
      <linearGradient id="${id}h" x1="0" y1="0" x2="0" y2="1"><stop stop-color="#fff" stop-opacity=".38"/><stop offset=".45" stop-color="#fff" stop-opacity="0"/></linearGradient>
      <clipPath id="${id}c"><path d="${SH}" transform="translate(50 50) scale(.84) translate(-50 -50)"/></clipPath>
      ${m.glow ? `<radialGradient id="${id}g"><stop stop-color="${m.glow}" stop-opacity=".55"/><stop offset="1" stop-color="${m.glow}" stop-opacity="0"/></radialGradient>` : ""}</defs>
    ${m.glow ? `<circle cx="50" cy="50" r="46" fill="url(#${id}g)"/>` : ""}
    ${m.ribbon ? `<path d="M38 70 L62 70 L62 99 L50 92 L38 99 Z" fill="url(#${id}b)" stroke="${m.rim[1]}" stroke-width="1.5" stroke-linejoin="round"/><path d="M38 91 L50 84 L62 91" fill="none" stroke="${m.rim[0]}" stroke-width="2"/>` : ""}
    ${m.wings ? `<g>${feathers(-1)}${feathers(1)}</g>` : ""}
    ${m.side ? `<path d="M23 50 L15 56 L25 59 Z M77 50 L85 56 L75 59 Z" fill="url(#${id}r)" stroke="rgba(10,7,16,.4)" stroke-width=".8"/>` : ""}
    ${m.spike ? `<path d="M50 3 L56 13 L44 13 Z" fill="url(#${id}r)" stroke="rgba(10,7,16,.4)" stroke-width=".8"/>` : ""}
    <path d="${SH}" fill="url(#${id}r)" stroke="rgba(10,7,16,.55)" stroke-width="1.2"/>
    <g clip-path="url(#${id}c)">
      <rect width="100" height="100" fill="url(#${id}f)"/>
      ${m.grain ? `<g fill="none" stroke="rgba(0,0,0,.18)" stroke-width="1.1"><path d="M30 24 Q38 40 32 58 Q28 72 36 84"/><path d="M62 18 Q56 34 64 48 Q72 62 62 82"/><ellipse cx="66" cy="62" rx="5" ry="8"/><path d="M44 18 Q48 30 44 40"/></g>` : ""}
      <rect x="50" width="50" height="100" fill="rgba(0,0,0,.16)"/>
      <rect width="100" height="100" fill="url(#${id}h)"/>
    </g>
    ${m.ring ? `<circle cx="50" cy="49" r="16.5" fill="none" stroke="url(#${id}s)" stroke-width="2.6"/>` : ""}
    <polygon points="${st}" fill="url(#${id}s)" stroke="rgba(10,7,16,.45)" stroke-width="1" stroke-linejoin="round"/>${facets}
    ${m.gems ? `<path d="M50 9 L53 13 L50 17 L47 13 Z M26 64 L29 67 L26 70 L23 67 Z M74 64 L77 67 L74 70 L71 67 Z" fill="#9DB4FF" stroke="#fff" stroke-width=".7"/>` : ""}
  </svg>`;
}
