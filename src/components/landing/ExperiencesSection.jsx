import { useEffect, useRef, useState } from "react";
import Icon from "@/components/ui/Icon";
import EngineHtml from "@/components/app/tabs/EngineHtml";
import { XPS, LEVELS } from "@/data/gamification.js";
import { AI_ANS } from "@/data/insights.js";
import { lvlBadge } from "@/lib/engine/badge.js";

/**
 * Las 4 experiencias clave (knet-frontend#22: antes eran plantillas HTML del motor).
 * Pestañas con estado: clic, flechas del teclado o el scroll (src/lib/cinematic/universe.js hace clic en la
 * `.xp-tab` que toca). Los textos van en español en un solo nodo cada frase: el traductor en vivo los pasa al inglés.
 */

const ok = { background: "rgba(16,185,129,.07)", border: "1px solid rgba(16,185,129,.3)" };

function Onboarding() {
  return (
    <>
      <div className="flex items-center justify-between gap-3 flex-wrap"><span className="chip chip-cyan"><Icon name="link" />Paso 1 de 3 · Perfil</span><span className="mono text-[12px] text-mute">linkedin-mcp · profile.read</span></div>
      <div className="grid md:grid-cols-[1fr_auto_1fr] gap-4 items-center">
        <div className="lm-card rounded-2xl p-5 bg-white/[.04] border border-white/10">
          <div className="lm-cover" aria-hidden="true" />
          <div className="flex gap-3 items-center">
            <div className="lm-av" aria-hidden="true">
              <svg viewBox="0 0 64 64" width="56" height="56"><defs><linearGradient id="lmBg" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#C77DFF" /><stop offset="1" stopColor="#5B1FA6" /></linearGradient><clipPath id="lmClip"><circle cx="32" cy="32" r="32" /></clipPath></defs><g clipPath="url(#lmClip)"><rect width="64" height="64" fill="url(#lmBg)" /><path d="M17 33c0-12 6-20 15-20s15 8 15 20v14H17z" fill="#2B1630" /><path d="M27 41h10v8H27z" fill="#D9A07F" /><path d="M8 64c2-11 11-16 24-16s22 5 24 16z" fill="#2E1550" /><path d="M26 48l6 9 6-9" fill="#F5F1FA" /><ellipse cx="32" cy="31" rx="10" ry="12" fill="#E8B796" /><path d="M21 30c1-10 6-14 12-14 6 0 10 4 11 11-5-1-9-4-11-8-2 5-6 9-12 11z" fill="#2B1630" /><circle cx="28" cy="32" r="1.2" fill="#2B1630" /><circle cx="36" cy="32" r="1.2" fill="#2B1630" /><path d="M29.5 37.5c1.6 1.2 3.4 1.2 5 0" stroke="#A0524B" strokeWidth="1.3" fill="none" strokeLinecap="round" /></g></svg>
              <span className="lm-in">in</span>
            </div>
            <div><div className="font-semibold flex items-center gap-1.5">Tu nombre<span className="lm-ok" aria-label="Perfil verificado"><Icon name="check" /></span></div><div className="text-mute text-[13px]">Tu cargo en tu empresa</div></div>
          </div>
          <div className="mt-4 grid gap-1.5 text-[13px] text-mute"><div className="h-2 rounded bg-white/10 w-11/12" /><div className="h-2 rounded bg-white/10 w-9/12" /><div className="h-2 rounded bg-white/10 w-10/12" /></div>
          <div className="flex flex-wrap gap-1.5 mt-4"><span className="chip">Kubernetes</span><span className="chip">ML Ops</span><span className="chip">Liderazgo</span></div>
        </div>
        <div className="flex md:flex-col items-center justify-center gap-2 text-accentsoft"><span className="mono text-[11px] text-mute">MCP</span><span className="ico" style={{ width: 28, height: 28 }}><Icon name="arrow" /></span></div>
        <div className="grid gap-2">
          <div className="field"><span className="text-mute">Rol</span><b>VP de Plataforma</b></div>
          <div className="field"><span className="text-mute">Industria</span><b>Retail</b></div>
          <div className="field"><span className="text-mute">Seniority</span><b>Directivo</b></div>
          <div className="field"><span className="text-mute">Intereses</span><b>Agentes · RAG · Datos</b></div>
        </div>
      </div>
      <div className="rounded-2xl p-4 flex gap-3 items-start" style={ok}><span className="ico" style={{ color: "var(--t-emerald)" }}><Icon name="check" /></span><div className="text-[14px]"><b>Perfil listo en 2,1 s.</b>{" "}<span className="text-mute">4 campos autorizados, 0 escritos a mano. La red de contactos quedó sin compartir por decisión del asistente.</span></div></div>
    </>
  );
}

function Gamification() {
  return (
    <>
      <div className="flex items-center justify-between gap-3 flex-wrap"><span className="chip chip-emerald"><Icon name="trophy" />Quest Profile</span><span className="mono text-[12px] text-mute">Temporada: Summit 2026</span></div>
      <div className="grid sm:grid-cols-[auto_1fr] gap-5 items-center">
        <div className="relative mx-auto" style={{ width: 132, height: 132 }}>
          <svg viewBox="0 0 120 120" width="132" height="132" aria-hidden="true"><circle cx="60" cy="60" r="52" stroke="rgba(255,255,255,.08)" strokeWidth="10" fill="none" /><circle cx="60" cy="60" r="52" stroke="url(#rg)" strokeWidth="10" fill="none" strokeLinecap="round" strokeDasharray="326.7" strokeDashoffset="117.6" transform="rotate(-90 60 60)" /><defs><linearGradient id="rg" x1="0" y1="0" x2="1" y2="1"><stop stopColor="#10B981" /><stop offset="1" stopColor="#3D6BFF" /></linearGradient></defs></svg>
          <div className="absolute inset-0 grid place-items-center text-center"><div><div className="font-display font-extrabold text-3xl">4</div><div className="mono text-[11px] text-mute">NIVEL</div></div></div>
        </div>
        <div className="grid gap-2 min-w-0">
          <div className="flex justify-between"><span className="font-semibold">Nivel 4 · Arquitecto</span><span className="mono text-[color:var(--t-emerald)] tabular">1.640 / 2.000 XP</span></div>
          <div className="mission done"><span className="ico-tile" style={{ width: 40, height: 40, background: "rgba(16,185,129,.18)", color: "var(--t-emerald)" }}><Icon name="check" /></span><div className="min-w-0"><div className="font-semibold text-[14px]">Check-in NFC en Keynote</div><div className="text-[12px] text-[color:var(--t-emerald)]">Completada</div></div><span className="mono text-[13px] text-[color:var(--t-emerald)]">+120</span></div>
          <div className="mission"><span className="ico-tile" style={{ width: 40, height: 40, background: "rgba(61,107,255,.1)", color: "var(--t-blue)" }}><Icon name="quiz" /></span><div className="min-w-0"><div className="font-semibold text-[14px]">Quiz en vivo: RAG</div><div className="text-[12px] text-mute">Abierta · Sala Quantum</div></div><span className="mono text-[13px] text-mute">+80</span></div>
        </div>
      </div>
      <div className="lp-lvls" aria-label="Ruta de niveles">
        {LEVELS.map((n, i) => {
          const got = i < 4, cur = i === 3;
          return (
            <div key={n} className={`lp-lvl ${got ? "" : "locked"} ${cur ? "cur" : ""}`}>
              <EngineHtml html={lvlBadge(i + 1, 40, !got)} />
              <div className="font-semibold leading-tight">{`${i + 1}. ${n}`}</div>
              <div className={`text-[11px] ${cur ? "" : "text-mute"}`} style={cur ? { color: "var(--t-emerald)" } : undefined}>{cur ? "Tu nivel actual" : got ? "Desbloqueado" : "Desde 2.000 XP · te faltan 360 XP"}</div>
            </div>
          );
        })}
      </div>
    </>
  );
}

const PILLS = ["¿Quién está en la sala de al lado?", "Resume el último keynote", "Agenda el café con mi match"];

function Concierge() {
  // Chat de ejemplo: cada sugerencia se pregunta una vez y responde tras «Pensando» (respuestas fijas de AI_ANS)
  const [asked, setAsked] = useState([]); // [{ q, answered }]
  const timers = useRef([]);
  useEffect(() => () => timers.current.forEach(clearTimeout), []);
  const reduce = typeof window !== "undefined" && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const ask = (q) => {
    setAsked((a) => (a.some((x) => x.q === q) ? a : a.concat({ q, answered: false })));
    timers.current.push(setTimeout(() => setAsked((a) => a.map((x) => (x.q === q ? { ...x, answered: true } : x))), reduce ? 60 : 700));
  };
  return (
    <>
      <div className="flex items-center justify-between gap-3 flex-wrap"><span className="chip chip-accent"><Icon name="bot" />AI Concierge</span><span className="mono text-[12px] text-mute">RAG · 148 sesiones indexadas</span></div>
      <div className="grid gap-3" id="chatBox">
        <div className="bubble me">Tengo 40 minutos libres. ¿Qué me conviene?</div>
        <div className="bubble ai">Dos opciones: <b>“RAG que sí escala”</b> empieza en 8 min en Lab 3 (encaja con ML Ops), o un café con <b>tu match de Data</b> (87% afinidad), que está libre hasta las 11:30.</div>
        {asked.map(({ q, answered }) => [
          <div key={q + "q"} className="bubble me">{PILLS[q]}</div>,
          answered
            ? <div key={q + "a"} className="bubble ai" dangerouslySetInnerHTML={{ __html: AI_ANS[q] }} />
            : <div key={q + "a"} className="bubble ai"><span className="caret mono text-mute">Pensando</span></div>,
        ])}
      </div>
      <div className="flex flex-wrap gap-2" id="aiPills">
        {PILLS.map((p, i) => {
          const used = asked.some((x) => x.q === i);
          return <button key={p} className="pill-btn" data-q={i} disabled={used} style={used ? { opacity: 0.5 } : undefined} onClick={() => ask(i)}>{p}</button>;
        })}
      </div>
    </>
  );
}

function Dossier() {
  const li = (icon, color, text) => (
    <li className="flex gap-2 items-center"><span className="ico" style={{ width: 16, height: 16, color }}><Icon name={icon} /></span>{text}</li>
  );
  return (
    <>
      <div className="flex items-center justify-between gap-3 flex-wrap"><span className="chip" style={{ color: "var(--t-lilac)", borderColor: "rgba(117,0,192,.45)", background: "rgba(117,0,192,.12)" }}><Icon name="file" />Generado al cierre del Summit</span><span className="mono text-[12px] text-mute">Dossier · Tu perfil</span></div>
      <div className="rounded-2xl p-5 sm:p-6 bg-white/[.035] border border-white/10 grid gap-5">
        <div>
          <div className="mono text-[11px] text-mute uppercase tracking-[.12em]">Top aprendizajes</div>
          <ol className="mt-2 grid gap-1.5 text-[14px] list-decimal pl-5">
            <li>Evaluar agentes por tarea completada, no por precisión aislada.{" "}<span className="mono text-[11px] text-mute">Keynote · min 14</span></li>
            <li>MCP reduce integraciones punto a punto a un contrato por herramienta.{" "}<span className="mono text-[11px] text-mute">Lab 1 · min 32</span></li>
            <li>El costo de RAG se controla en la recuperación, no en el modelo.{" "}<span className="mono text-[11px] text-mute">Lab 3 · min 21</span></li>
          </ol>
        </div>
        <div className="grid sm:grid-cols-2 gap-4">
          <div><div className="mono text-[11px] text-mute uppercase tracking-[.12em]">Contactos clave</div>
            <ul className="mt-2 grid gap-1.5 text-[14px]">{li("users", "var(--t-blue)", "Head de Data · seguimiento RAG")}{li("users", "var(--t-blue)", "Founder de observabilidad · design partner")}</ul></div>
          <div><div className="mono text-[11px] text-mute uppercase tracking-[.12em]">Plan de 30 días</div>
            <ul className="mt-2 grid gap-1.5 text-[14px]">{li("target", "var(--t-emerald)", "Piloto MCP con 2 herramientas")}{li("target", "var(--t-emerald)", "Benchmark de costos de RAG")}</ul></div>
        </div>
      </div>
      <div className="flex flex-wrap gap-2"><span className="chip"><Icon name="file" />Exportable a PDF y CRM</span><span className="chip"><Icon name="clock" />Listo 15 min tras el cierre</span><span className="chip"><Icon name="star" />1.640 XP · 4 insignias</span></div>
    </>
  );
}

const STAGES = { onb: Onboarding, gam: Gamification, ai: Concierge, dos: Dossier };

export default function ExperiencesSection() {
  const [cur, setCur] = useState(XPS[0].id);
  const tabRefs = useRef({});
  const go = (id, focus) => { setCur(id); if (focus) tabRefs.current[id]?.focus(); };
  const onKey = (e) => {
    const i = XPS.findIndex((x) => x.id === cur), n = XPS.length;
    if (["ArrowDown", "ArrowRight"].includes(e.key)) { e.preventDefault(); go(XPS[(i + 1) % n].id, true); }
    if (["ArrowUp", "ArrowLeft"].includes(e.key)) { e.preventDefault(); go(XPS[(i - 1 + n) % n].id, true); }
  };
  const Stage = STAGES[cur];
  return (
    <section className="band xp-sec" id="caracteristicas" style={{ background: "linear-gradient(180deg, transparent, rgba(var(--d-rgb),.4) 20%, rgba(var(--d-rgb),.4) 80%, transparent)" }}>
      <div className="cine-pin xp-pin" id="chXp" style={{ "--len": "4" }}>
        <div className="cine-sticky">
          <div className="wrap">
            <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
              <div className="max-w-2xl">
                <span className="eyebrow" data-i18n="feat.eyebrow">Las 4 experiencias clave</span>
                {" "}
                <h2 className="h2 mt-4" data-i18n="feat.h2">Un recorrido inteligente, del registro al día después.</h2>
              </div>
            </div>
            <div className="grid lg:grid-cols-[380px_1fr] gap-6 mt-12 items-start">
              <div role="tablist" aria-label="Experiencias KNET" aria-orientation="vertical" className="grid gap-2" id="xpTabs" onKeyDown={onKey}>
                {XPS.map((x, i) => {
                  const on = x.id === cur;
                  return (
                    <button key={x.id} ref={(el) => { tabRefs.current[x.id] = el; }} className="xp-tab" role="tab" id={`xt-${x.id}`} aria-controls="xpStage"
                      aria-selected={on} tabIndex={on ? 0 : -1} data-x={x.id} onClick={() => go(x.id)}>
                      <span className="ico-tile" style={{ background: `rgba(${x.color},.14)`, color: x.fg }}><Icon name={x.icon} /></span>
                      <span className="min-w-0"><span className="mono text-[11px] text-mute block">{`Experiencia 0${i + 1}`}</span><span className="ttl block">{x.ttl}</span><span className="sub block">{x.sub}</span></span>
                    </button>
                  );
                })}
              </div>
              <div className="stage glass-deep p-5 sm:p-8 min-w-0" id="xpStage" role="tabpanel" tabIndex="0" aria-labelledby={`xt-${cur}`}>
                {/* key: cada pestaña entra de nuevo con su animación y el chat de ejemplo vuelve a empezar */}
                <div key={cur} className="grid gap-5 reveal-in"><Stage /></div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
