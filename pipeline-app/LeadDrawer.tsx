import React, { useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { gsap } from 'gsap';
import { AtSign, Globe, MessageCircle, Trash2, X } from 'lucide-react';
import { Field, Lead, STAGES, normPhone, prettyPhone, stageOf } from './data';
import { reduceMotion } from './Board';

type Props = {
  lead: Lead;
  isNew: boolean;
  onSave: (lead: Lead) => void;
  onDelete: (id: string) => void;
  onClose: () => void;
};

const isMobile = () => window.matchMedia('(max-width: 640px)').matches;

export default function LeadDrawer({ lead, isNew, onSave, onDelete, onClose }: Props) {
  const [draft, setDraft] = useState<Lead>(lead);
  const rootRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLFormElement>(null);
  const closing = useRef(false);

  const set = (f: Field) => (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) =>
    setDraft(d => ({ ...d, [f]: e.target.value }));

  useLayoutEffect(() => {
    const ctx = gsap.context(() => {
      if (reduceMotion()) return;
      const m = isMobile();
      gsap.fromTo('.drawer-backdrop', { opacity: 0 }, { opacity: 1, duration: 0.3, ease: 'power2.out' });
      gsap.fromTo(panelRef.current, m ? { yPercent: 100 } : { xPercent: 100 }, { xPercent: 0, yPercent: 0, duration: 0.55, ease: 'expo.out' });
      gsap.from('.drawer-section', { y: 14, opacity: 0, duration: 0.5, ease: 'power3.out', stagger: 0.05, delay: 0.12 });
    }, rootRef);
    const picker = rootRef.current?.querySelector<HTMLElement>('.stage-picker');
    const chip = picker?.querySelector<HTMLElement>('.stage-chip.on');
    if (picker && chip) picker.scrollLeft = chip.offsetLeft - picker.offsetLeft - (picker.clientWidth - chip.offsetWidth) / 2;
    const esc = (e: KeyboardEvent) => { if (e.key === 'Escape') close(); };
    window.addEventListener('keydown', esc);
    document.body.style.overflow = 'hidden';
    return () => { ctx.revert(); window.removeEventListener('keydown', esc); document.body.style.overflow = ''; };
  }, []);

  /** fecha com animação e depois executa `then` */
  const close = (then?: () => void) => {
    if (closing.current) return;
    closing.current = true;
    const done = () => { onClose(); then?.(); };
    if (reduceMotion()) return done();
    const m = isMobile();
    gsap.to(panelRef.current, { ...(m ? { yPercent: 100 } : { xPercent: 100 }), duration: 0.38, ease: 'power3.in' });
    gsap.to(rootRef.current!.querySelector('.drawer-backdrop'), { opacity: 0, duration: 0.38, onComplete: done });
  };

  const save = (e: React.FormEvent) => {
    e.preventDefault();
    const out = { ...draft, Telefone: normPhone(draft.Telefone) };
    close(() => onSave(out));
  };

  const remove = () => {
    if (!confirm(`Excluir ${lead.Empresa || 'este lead'} do pipeline?`)) return;
    close(() => onDelete(lead.ID));
  };

  const phone = draft.Telefone.replace(/\D/g, '');
  const site = draft.Site && (/^https?:/i.test(draft.Site) ? draft.Site : 'https://' + draft.Site);
  const ig = draft.Instagram && 'https://instagram.com/' + draft.Instagram.replace(/^@/, '').replace(/^.*instagram\.com\//, '');
  const current = stageOf(draft);

  const input = (f: Field, label: string, props: React.InputHTMLAttributes<HTMLInputElement> = {}) => (
    <label className="field">
      <span>{label}</span>
      <input value={draft[f]} onChange={set(f)} {...props} />
    </label>
  );

  return createPortal(
    <div className="drawer-root" ref={rootRef}>
      <div className="drawer-backdrop" onClick={() => close()} />
      <form className="drawer" ref={panelRef} onSubmit={save} role="dialog" aria-modal="true" aria-label="Detalhes do lead">
        <div className="drawer-grip" />
        <header className="drawer-head">
          <div className="drawer-title">
            <span className="eyebrow">{isNew ? 'Novo lead' : prettyPhone(draft.Telefone) || 'Lead'}</span>
            <h2>{draft.Empresa || 'Sem nome'}</h2>
          </div>
          <button type="button" className="icon-btn" onClick={() => close()} aria-label="Fechar"><X size={18} /></button>
        </header>

        {!isNew && (phone || site || ig) && (
          <div className="drawer-actions">
            {phone && <a className="chip-link wa" href={`https://wa.me/${phone}`} target="_blank" rel="noopener noreferrer"><MessageCircle size={15} /> WhatsApp</a>}
            {site && <a className="chip-link" href={site} target="_blank" rel="noopener noreferrer"><Globe size={15} /> Site</a>}
            {ig && <a className="chip-link" href={ig} target="_blank" rel="noopener noreferrer"><AtSign size={15} /> Instagram</a>}
          </div>
        )}

        <div className="drawer-body">
          {(draft.Score || draft.Rating) && (
            <section className="drawer-section score-box">
              {draft.Score && <div className={`score-n${Number(draft.Score) >= 70 ? ' hi' : ''}`}><b>{draft.Score}</b><span>score</span></div>}
              <div className="score-why">
                <span>{draft.Motivo || 'Chance de fechar'}</span>
                {draft.Rating && <small>★ {draft.Rating}{draft.Reviews ? ` · ${draft.Reviews} reviews no Google` : ''}{draft.Fuso ? ` · ${draft.Fuso.replace('America/', '').replace('_', ' ')}` : ''}</small>}
              </div>
            </section>
          )}

          <section className="drawer-section">
            <h3>Etapa</h3>
            <div className="stage-picker">
              {STAGES.map(s => (
                <button
                  type="button" key={s.id}
                  className={`stage-chip${current === s.id ? ' on' : ''}`}
                  style={{ '--stage': s.color } as React.CSSProperties}
                  onClick={() => setDraft(d => ({ ...d, ETAPA: s.id }))}
                  title={s.hint}
                ><i />{s.name}</button>
              ))}
            </div>
          </section>

          <section className="drawer-section">
            <h3>Empresa</h3>
            <div className="grid2">
              {input('Empresa', 'Nome da empresa', { required: true, autoFocus: isNew })}
              {input('Contato', 'Dono / contato')}
              {input('Nicho', 'Nicho', { placeholder: 'cleaning, construcao…' })}
              {input('NotaSite', 'Nota do site (0–10)', { inputMode: 'numeric' })}
              {input('Site', 'Site', { placeholder: 'vazio = não tem' })}
              {input('Instagram', 'Instagram', { placeholder: '@perfil' })}
            </div>
          </section>

          <section className="drawer-section">
            <h3>Contato</h3>
            <div className="grid2">
              {input('Telefone', 'Telefone', { inputMode: 'tel', placeholder: '+1 508 555 1234' })}
              <label className="field">
                <span>WhatsApp</span>
                <div className="seg">
                  {['?', 'SIM', 'NAO'].map(v => (
                    <button type="button" key={v} className={draft.WhatsApp === v || (!draft.WhatsApp && v === '?') ? 'on' : ''}
                      onClick={() => setDraft(d => ({ ...d, WhatsApp: v }))}>{v === '?' ? 'Não validado' : v === 'SIM' ? 'Tem' : 'Não tem'}</button>
                  ))}
                </div>
              </label>
              {input('Email', 'Email', { type: 'email', inputMode: 'email' })}
              {input('Idioma', 'Idioma (en / es / pt)', { maxLength: 2, placeholder: 'en' })}
              {input('Cidade', 'Cidade')}
              {input('Estado', 'Estado', { maxLength: 2, placeholder: 'MA' })}
            </div>
          </section>

          <section className="drawer-section">
            <h3>Prospecção</h3>
            <div className="grid2">
              {input('Tentativas', 'Mensagens sem resposta', { inputMode: 'numeric' })}
              {input('Valor', 'Valor (US$)', { inputMode: 'numeric' })}
              {input('UltimoContato', 'Último contato', { type: 'datetime-local' })}
              {input('ProximoFollowUp', 'Próximo follow-up', { type: 'date' })}
              {input('Origem', 'Origem (lista)')}
              <label className="field">
                <span>Opt-out</span>
                <div className="seg">
                  <button type="button" className={draft.OptOut !== 'SIM' ? 'on' : ''} onClick={() => setDraft(d => ({ ...d, OptOut: '' }))}>Pode contatar</button>
                  <button type="button" className={draft.OptOut === 'SIM' ? 'on bad' : ''} onClick={() => setDraft(d => ({ ...d, OptOut: 'SIM' }))}>Pediu pra sair</button>
                </div>
              </label>
            </div>
            <label className="field full">
              <span>Observações</span>
              <textarea value={draft.Observacoes} onChange={set('Observacoes')} rows={4} placeholder="O que o lead falou, o que pediu na prévia…" />
            </label>
          </section>
        </div>

        <footer className="drawer-foot">
          {!isNew && <button type="button" className="btn ghost danger" onClick={remove}><Trash2 size={15} /> Excluir</button>}
          <span className="grow" />
          <button type="button" className="btn ghost" onClick={() => close()}>Cancelar</button>
          <button type="submit" className="btn primary">Salvar</button>
        </footer>
      </form>
    </div>,
    document.body,
  );
}
