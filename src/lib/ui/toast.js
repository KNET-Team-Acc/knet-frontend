import { P } from "@/data/icons.js";

const svg = (n) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${P[n] || P.spark}"/></svg>`;

/** Aviso flotante en #toasts (html = contenido ya escapado por quien llama) */
export function toast(html, icon = "check") {
  const host = document.getElementById("toasts"); if (!host) return;
  const t = document.createElement("div"); t.className = "toast";
  t.innerHTML = `<span class="ico-tile" style="width:32px;height:32px;border-radius:10px;background:rgba(16,185,129,.18);color:var(--t-emerald)">${svg(icon)}</span><div>${html}</div>`;
  host.appendChild(t);
  setTimeout(() => { t.classList.add("out"); setTimeout(() => t.remove(), 320); }, 2800);
}
