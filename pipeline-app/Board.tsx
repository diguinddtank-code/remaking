import React, { useLayoutEffect, useRef, useState } from 'react';
import { gsap } from 'gsap';
import { Flip } from 'gsap/Flip';
import { Clock, MessageCircle } from 'lucide-react';
import { Lead, STAGES, StageId, daysSince, stageOf } from './data';

gsap.registerPlugin(Flip);

export const reduceMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/* ------------------------------------------------------------------
   Motion: quem muda os leads chama captureLayout()/prepareFly() ANTES
   do setState; o Board anima depois que o React pinta o DOM novo.
------------------------------------------------------------------- */
type Fly = { id: string; ghost: HTMLElement; left: number; top: number };
const motion: { state: Flip.FlipState | null; fly: Fly | null } = { state: null, fly: null };

const cardSel = (exclude?: string) =>
  [...document.querySelectorAll<HTMLElement>('[data-flip-id]')].filter(el => el.dataset.flipId !== exclude);

export function captureLayout(excludeId?: string) {
  if (reduceMotion()) return;
  const els = cardSel(excludeId);
  motion.state = els.length ? Flip.getState(els) : null;
}

function makeGhost(from: HTMLElement): Fly['ghost'] {
  const r = from.getBoundingClientRect();
  const ghost = from.cloneNode(true) as HTMLElement;
  ghost.removeAttribute('data-flip-id');
  ghost.classList.add('card-ghost');
  Object.assign(ghost.style, { left: r.left + 'px', top: r.top + 'px', width: r.width + 'px', height: r.height + 'px' });
  document.body.appendChild(ghost);
  return ghost;
}

/** Prepara o "voo" de um card que vai mudar de etapa (usa o card atual na tela). */
export function prepareFly(id: string) {
  if (reduceMotion()) return;
  const el = document.querySelector<HTMLElement>(`[data-flip-id="${id}"]`);
  if (!el) return;
  const ghost = makeGhost(el);
  const r = el.getBoundingClientRect();
  motion.fly = { id, ghost, left: r.left, top: r.top };
}

/* ------------------------------------------------------------------ */

type Props = {
  leads: Lead[];
  onOpen: (id: string) => void;
  onMove: (id: string, stage: StageId) => void;
};

const PAGE = 60;

export default function Board({ leads, onOpen, onMove }: Props) {
  const boardRef = useRef<HTMLDivElement>(null);
  const [limits, setLimits] = useState<Record<string, number>>({});

  // Depois de cada render: roda o Flip dos vizinhos e o voo do card movido
  useLayoutEffect(() => {
    if (motion.state) {
      const state = motion.state; motion.state = null;
      Flip.from(state, {
        targets: cardSel(motion.fly?.id),
        duration: 0.55, ease: 'power3.inOut', prune: true,
        onEnter: els => gsap.fromTo(els, { opacity: 0, scale: 0.96 }, { opacity: 1, scale: 1, duration: 0.4, ease: 'power2.out' }),
      });
    }
    if (motion.fly) {
      const { id, ghost, left, top } = motion.fly; motion.fly = null;
      const target = document.querySelector<HTMLElement>(`[data-flip-id="${id}"]`);
      if (!target) { gsap.to(ghost, { opacity: 0, scale: 0.9, duration: 0.25, onComplete: () => ghost.remove() }); return; }
      target.closest('.col-cards')?.scrollTo({ top: 0 });
      const r = target.getBoundingClientRect();
      gsap.set(target, { opacity: 0 });
      gsap.to(ghost, {
        x: r.left - left, y: r.top - top, width: r.width, height: r.height,
        rotate: 0, scale: 1, duration: 0.6, ease: 'power3.inOut',
        onComplete: () => {
          gsap.set(target, { opacity: 1 });
          ghost.remove();
          gsap.fromTo(target, { boxShadow: '0 0 0 2px rgba(167,139,250,.9)' }, { boxShadow: '0 0 0 0px rgba(167,139,250,0)', duration: 0.9, ease: 'power2.out', clearProps: 'boxShadow' });
        },
      });
    }
  });

  // Entrada suave das colunas
  useLayoutEffect(() => {
    if (reduceMotion() || !boardRef.current) return;
    const ctx = gsap.context(() => {
      gsap.from('.col', { y: 18, opacity: 0, duration: 0.7, ease: 'power3.out', stagger: 0.045 });
    }, boardRef);
    return () => ctx.revert();
  }, []);

  /* ---------------- arrastar (mouse + toque) ---------------- */
  const drag = useRef<{
    id: string; el: HTMLElement; pointerId: number; type: string;
    sx: number; sy: number; active: boolean; timer?: number;
    ghost?: HTMLElement; ox: number; oy: number; left: number; top: number;
    xTo?: (v: number) => void; yTo?: (v: number) => void;
    over?: HTMLElement | null; px: number; py: number; raf?: number;
  } | null>(null);

  const setOver = (col: HTMLElement | null) => {
    const d = drag.current; if (!d || d.over === col) return;
    d.over?.classList.remove('is-over');
    col?.classList.add('is-over');
    d.over = col;
  };

  const autoScroll = () => {
    const d = drag.current, b = boardRef.current;
    if (!d?.active || !b) return;
    const r = b.getBoundingClientRect(), edge = 70;
    if (d.px < r.left + edge) b.scrollLeft -= Math.ceil((r.left + edge - d.px) / 5);
    else if (d.px > r.right - edge) b.scrollLeft += Math.ceil((d.px - (r.right - edge)) / 5);
    const under = document.elementFromPoint(d.px, d.py)?.closest('.col-cards') as HTMLElement | null;
    if (under) {
      const cr = under.getBoundingClientRect();
      if (d.py < cr.top + 50) under.scrollTop -= 8; else if (d.py > cr.bottom - 50) under.scrollTop += 8;
    }
    d.raf = requestAnimationFrame(autoScroll);
  };

  const begin = () => {
    const d = drag.current; if (!d || d.active) return;
    d.active = true;
    const r = d.el.getBoundingClientRect();
    d.left = r.left; d.top = r.top; d.ox = d.sx - r.left; d.oy = d.sy - r.top;
    d.ghost = makeGhost(d.el);
    d.el.classList.add('is-placeholder');
    document.body.classList.add('is-dragging');
    if (d.type === 'touch') navigator.vibrate?.(12);
    gsap.to(d.ghost, { scale: 1.04, rotate: -1.5, duration: 0.22, ease: 'power2.out' });
    d.xTo = gsap.quickTo(d.ghost, 'x', { duration: 0.28, ease: 'power3' });
    d.yTo = gsap.quickTo(d.ghost, 'y', { duration: 0.28, ease: 'power3' });
    d.raf = requestAnimationFrame(autoScroll);
  };

  const onPointerDown = (e: React.PointerEvent, id: string) => {
    if (e.button !== 0) return;
    const el = e.currentTarget as HTMLElement;
    drag.current = { id, el, pointerId: e.pointerId, type: e.pointerType, sx: e.clientX, sy: e.clientY, px: e.clientX, py: e.clientY, active: false, ox: 0, oy: 0, left: 0, top: 0 };
    if (e.pointerType === 'touch') drag.current.timer = window.setTimeout(begin, 280);
    window.addEventListener('pointermove', onPointerMove);
    window.addEventListener('pointerup', onPointerUp);
    window.addEventListener('pointercancel', onPointerCancel);
    window.addEventListener('touchmove', blockTouch, { passive: false });
  };

  const blockTouch = (e: TouchEvent) => { if (drag.current?.active) e.preventDefault(); };

  const onPointerMove = (e: PointerEvent) => {
    const d = drag.current; if (!d || e.pointerId !== d.pointerId) return;
    d.px = e.clientX; d.py = e.clientY;
    const dist = Math.hypot(e.clientX - d.sx, e.clientY - d.sy);
    if (!d.active) {
      if (d.type === 'touch') { if (dist > 10) cleanup(); return; } // é scroll, não arraste
      if (dist > 5) begin(); else return;
    }
    d.xTo!(e.clientX - d.ox - d.left);
    d.yTo!(e.clientY - d.oy - d.top);
    const col = document.elementFromPoint(e.clientX, e.clientY)?.closest<HTMLElement>('[data-stage]') ?? null;
    setOver(col);
  };

  const finishDrag = (drop: boolean) => {
    const d = drag.current; if (!d) return;
    const stage = d.over?.dataset.stage as StageId | undefined;
    const lead = leads.find(l => l.ID === d.id);
    setOver(null);
    document.body.classList.remove('is-dragging');
    if (drop && stage && lead && stageOf(lead) !== stage) {
      // entrega o ghost pro "voo" até a posição nova
      motion.fly = { id: d.id, ghost: d.ghost!, left: d.left, top: d.top };
      gsap.killTweensOf(d.ghost!);
      captureLayout(d.id);
      d.el.classList.remove('is-placeholder');
      onMove(d.id, stage);
    } else {
      const ghost = d.ghost!, el = d.el;
      gsap.to(ghost, {
        x: 0, y: 0, scale: 1, rotate: 0, duration: 0.45, ease: 'power3.out',
        onComplete: () => { ghost.remove(); el.classList.remove('is-placeholder'); },
      });
    }
  };

  const cleanup = () => {
    const d = drag.current; if (!d) return;
    clearTimeout(d.timer);
    if (d.raf) cancelAnimationFrame(d.raf);
    window.removeEventListener('pointermove', onPointerMove);
    window.removeEventListener('pointerup', onPointerUp);
    window.removeEventListener('pointercancel', onPointerCancel);
    window.removeEventListener('touchmove', blockTouch);
    drag.current = null;
  };

  const onPointerUp = (e: PointerEvent) => {
    const d = drag.current; if (!d || e.pointerId !== d.pointerId) return;
    if (d.active) finishDrag(true); else onOpen(d.id);
    cleanup();
  };
  const onPointerCancel = () => { if (drag.current?.active) finishDrag(false); cleanup(); };

  /* ---------------- navegação por etapa (celular) ---------------- */
  const [active, setActive] = useState(0);
  const navRef = useRef<HTMLDivElement>(null);
  const onBoardScroll = () => {
    const b = boardRef.current; if (!b) return;
    const cols = [...b.querySelectorAll<HTMLElement>('.col')];
    const x = b.scrollLeft + 24;
    let i = 0; cols.forEach((c, k) => { if (c.offsetLeft - b.offsetLeft <= x) i = k; });
    if (i !== active) {
      setActive(i);
      navRef.current?.children[i]?.scrollIntoView({ block: 'nearest', inline: 'center', behavior: 'smooth' });
    }
  };
  const goTo = (i: number) => {
    const b = boardRef.current; const col = b?.querySelectorAll<HTMLElement>('.col')[i]; if (!b || !col) return;
    b.scrollTo({ left: col.offsetLeft - b.offsetLeft - 16, behavior: reduceMotion() ? 'auto' : 'smooth' });
  };

  /* ---------------- render ---------------- */
  return (
    <>
    <nav className="stage-nav" ref={navRef} aria-label="Etapas">
      {STAGES.map((s, i) => (
        <button key={s.id} className={i === active ? 'on' : ''} style={{ '--stage': s.color } as React.CSSProperties} onClick={() => goTo(i)}>
          <i />{s.name}<b>{leads.filter(l => stageOf(l) === s.id).length}</b>
        </button>
      ))}
    </nav>
    <div className="board" ref={boardRef} onScroll={onBoardScroll}>
      {STAGES.map(s => {
        const items = leads.filter(l => stageOf(l) === s.id);
        const limit = limits[s.id] ?? PAGE;
        return (
          <section className="col" key={s.id} data-stage={s.id} style={{ '--stage': s.color } as React.CSSProperties}>
            <header className="col-head" title={s.hint}>
              <span className="col-dot" />
              <span className="col-name">{s.name}</span>
              <span className="col-count">{items.length}</span>
            </header>
            <div className="col-cards">
              {items.slice(0, limit).map(l => (
                <Card key={l.ID} lead={l} onPointerDown={e => onPointerDown(e, l.ID)} onOpen={() => onOpen(l.ID)} />
              ))}
              {items.length > limit && (
                <button className="col-more" onClick={() => setLimits(m => ({ ...m, [s.id]: limit + PAGE }))}>
                  Mostrar mais {Math.min(PAGE, items.length - limit)} de {items.length - limit}
                </button>
              )}
              {!items.length && <div className="col-empty">Solte um lead aqui</div>}
            </div>
          </section>
        );
      })}
    </div>
    </>
  );
}

function Card({ lead: l, onPointerDown, onOpen }: { lead: Lead; onPointerDown: (e: React.PointerEvent) => void; onOpen: () => void }) {
  const d = daysSince(l.UltimoContato);
  const tent = Number(l.Tentativas) || 0;
  const place = [l.Cidade, l.Estado].filter(Boolean).join(', ');
  const phone = l.Telefone.replace(/\D/g, '');
  return (
    <article
      className="card"
      data-flip-id={l.ID}
      tabIndex={0}
      onPointerDown={onPointerDown}
      onKeyDown={e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onOpen(); } }}
      aria-label={`${l.Empresa}, abrir detalhes`}
    >
      <div className="card-top">
        <h4 className="card-title">{l.Empresa || '(sem nome)'}</h4>
        {phone && l.WhatsApp !== 'NAO' && (
          <a
            className={`card-wa${l.WhatsApp === 'SIM' ? ' ok' : ''}`}
            href={`https://wa.me/${phone}`} target="_blank" rel="noopener noreferrer"
            title={l.WhatsApp === 'SIM' ? 'Abrir no WhatsApp' : 'WhatsApp não validado'}
            onPointerDown={e => e.stopPropagation()} onClick={e => e.stopPropagation()}
          ><MessageCircle size={14} /></a>
        )}
      </div>
      {(l.Contato || place) && <p className="card-sub">{[l.Contato, place].filter(Boolean).join(' · ')}</p>}
      <div className="card-tags">
        {l.Score && <span className={`tag tag-score${Number(l.Score) >= 70 ? ' hi' : ''}`} title={l.Motivo || 'Score'}>{l.Score}</span>}
        {l.Nicho && <span className="tag">{l.Nicho}</span>}
        {(!l.Site || l.NotaSite === '0') && <span className="tag tag-hot">sem site</span>}
        {l.WhatsApp === 'NAO' && <span className="tag tag-bad">sem WhatsApp</span>}
        {l.OptOut === 'SIM' && <span className="tag tag-bad">opt-out</span>}
      </div>
      {(d !== null || tent > 0) && (
        <footer className="card-foot">
          {d !== null && <span className={d >= 5 ? 'warn' : ''}><Clock size={12} /> {d === 0 ? 'hoje' : `há ${d}d`}</span>}
          {tent > 0 && <span>{tent}/3 msgs</span>}
        </footer>
      )}
    </article>
  );
}
