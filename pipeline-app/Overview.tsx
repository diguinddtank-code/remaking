import React, { useLayoutEffect, useMemo, useRef } from 'react';
import { gsap } from 'gsap';
import { ChevronRight, Clock, Flame } from 'lucide-react';
import { Lead, STAGES, StageId, daysSince, stageOf, today } from './data';
import { reduceMotion } from './Board';

// Ordem do funil: cada etapa conta quem chegou nela OU passou dela
const FUNNEL: { id: StageId; label: string }[] = [
  { id: 'qualificado', label: 'Qualificados' },
  { id: 'abordado', label: 'Abordados' },
  { id: 'respondeu', label: 'Responderam' },
  { id: 'interessado', label: 'Pediram prévia' },
  { id: 'proposta', label: 'Proposta' },
  { id: 'ganho', label: 'Fechados' },
];
const RANK: Record<StageId, number> = { base: 0, qualificado: 1, abordado: 2, followup: 2, respondeu: 3, interessado: 4, proposta: 5, ganho: 6, perdido: -1 };

export default function Overview({ leads, onOpen }: { leads: Lead[]; onOpen: (id: string) => void }) {
  const ref = useRef<HTMLDivElement>(null);

  const data = useMemo(() => {
    // perdido: conta até onde chegou (respondeu/opt-out = chegou a responder; senão abordado)
    const reach = (l: Lead) => {
      const s = stageOf(l);
      if (s !== 'perdido') return RANK[s];
      return l.OptOut === 'SIM' || /respond/i.test(l.Observacoes) ? 3 : Number(l.Tentativas) > 0 ? 2 : 1;
    };
    const funnel = FUNNEL.map(f => ({ ...f, n: leads.filter(l => reach(l) >= RANK[f.id]).length }));
    const group = (key: 'Estado' | 'Nicho') => {
      const m = new Map<string, number>();
      leads.forEach(l => { const k = l[key] || '—'; m.set(k, (m.get(k) || 0) + 1); });
      return [...m.entries()].sort((a, b) => b[1] - a[1]).slice(0, 7);
    };
    const t = today();
    const overdue = leads
      .filter(l => ['abordado', 'followup'].includes(stageOf(l)) && l.OptOut !== 'SIM' &&
        ((l.ProximoFollowUp && l.ProximoFollowUp <= t) || (!l.ProximoFollowUp && (daysSince(l.UltimoContato) ?? 0) >= 2)))
      .slice(0, 8);
    const hot = leads.filter(l => ['interessado', 'proposta'].includes(stageOf(l))).slice(0, 8);
    return { funnel, estados: group('Estado'), nichos: group('Nicho'), overdue, hot };
  }, [leads]);

  useLayoutEffect(() => {
    if (reduceMotion()) return;
    const ctx = gsap.context(() => {
      gsap.from('.ov-card', { y: 20, opacity: 0, duration: 0.7, ease: 'power3.out', stagger: 0.07 });
      gsap.from('.bar-fill', { scaleX: 0, transformOrigin: 'left center', duration: 1.1, ease: 'expo.out', stagger: 0.05, delay: 0.15 });
    }, ref);
    return () => ctx.revert();
  }, []);

  const top = Math.max(1, data.funnel[0].n);
  const maxE = Math.max(1, ...data.estados.map(e => e[1]));
  const maxN = Math.max(1, ...data.nichos.map(e => e[1]));

  return (
    <div className="overview" ref={ref}>
      <section className="ov-card ov-funnel">
        <header><h3>Funil de conversão</h3><span className="muted">de qualificado até fechado</span></header>
        <div className="funnel">
          {data.funnel.map((f, i) => {
            const prev = i ? data.funnel[i - 1].n : 0;
            const conv = i && prev ? Math.round((f.n / prev) * 100) : null;
            const color = STAGES.find(s => s.id === f.id)!.color;
            return (
              <div className="funnel-row" key={f.id}>
                <span className="funnel-label">{f.label}</span>
                <div className="bar"><div className="bar-fill" style={{ width: `${(f.n / top) * 100}%`, background: color }} /></div>
                <span className="funnel-n">{f.n}</span>
                <span className="funnel-conv">{conv !== null ? `${conv}%` : ''}</span>
              </div>
            );
          })}
        </div>
      </section>

      <section className="ov-card">
        <header><h3><Clock size={16} /> Follow-up atrasado</h3><span className="muted">{data.overdue.length}</span></header>
        <LeadList items={data.overdue} empty="Nada atrasado 👌" onOpen={onOpen} />
      </section>

      <section className="ov-card">
        <header><h3><Flame size={16} /> Leads quentes</h3><span className="muted">{data.hot.length}</span></header>
        <LeadList items={data.hot} empty="Ainda nenhum lead quente" onOpen={onOpen} />
      </section>

      <section className="ov-card">
        <header><h3>Por estado</h3></header>
        <Bars rows={data.estados} max={maxE} />
      </section>

      <section className="ov-card">
        <header><h3>Por nicho</h3></header>
        <Bars rows={data.nichos} max={maxN} />
      </section>
    </div>
  );
}

function Bars({ rows, max }: { rows: [string, number][]; max: number }) {
  if (!rows.length) return <p className="muted pad">Sem dados</p>;
  return (
    <div className="bars">
      {rows.map(([k, n]) => (
        <div className="bars-row" key={k}>
          <span className="bars-k">{k}</span>
          <div className="bar"><div className="bar-fill" style={{ width: `${(n / max) * 100}%` }} /></div>
          <span className="bars-n">{n}</span>
        </div>
      ))}
    </div>
  );
}

function LeadList({ items, empty, onOpen }: { items: Lead[]; empty: string; onOpen: (id: string) => void }) {
  if (!items.length) return <p className="muted pad">{empty}</p>;
  return (
    <ul className="lead-list">
      {items.map(l => {
        const s = STAGES.find(x => x.id === stageOf(l))!;
        const d = daysSince(l.UltimoContato);
        return (
          <li key={l.ID}>
            <button onClick={() => onOpen(l.ID)}>
              <i style={{ background: s.color }} />
              <span className="ll-main"><b>{l.Empresa}</b><small>{[l.Cidade, l.Estado].filter(Boolean).join(', ')}{d !== null ? ` · há ${d}d` : ''}</small></span>
              <ChevronRight size={16} className="muted" />
            </button>
          </li>
        );
      })}
    </ul>
  );
}
