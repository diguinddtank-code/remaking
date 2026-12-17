import React, { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { gsap } from 'gsap';
import { Download, Inbox, LayoutGrid, PieChart, Plus, RefreshCw, Search, Settings, Sparkles, Upload, X } from 'lucide-react';
import Board, { captureLayout, prepareFly, reduceMotion } from './Board';
import LeadDrawer from './LeadDrawer';
import Overview from './Overview';
import {
  Lead, PRICE, STAGES, StageId, SyncConfig, blankLead, demoLeads, exportCSV, fetchRemote, importCSV,
  loadConfig, loadLeads, money, norm, pushRemote, saveConfig, saveLeads, stageOf,
} from './data';
import logo from './assets/logo-mark.webp';

type Tab = 'board' | 'overview';
type Sync = { state: 'local' | 'loading' | 'ok' | 'err'; text: string };

export default function App() {
  const [leads, setLeads] = useState<Lead[]>(loadLeads);
  const [cfg, setCfg] = useState<SyncConfig>(loadConfig);
  const [sync, setSync] = useState<Sync>({ state: 'local', text: 'Salvo neste navegador' });
  const [tab, setTab] = useState<Tab>('board');
  const [q, setQ] = useState('');
  const [nicho, setNicho] = useState('');
  const [estado, setEstado] = useState('');
  const [wa, setWa] = useState('');
  const [open, setOpen] = useState<{ lead: Lead; isNew: boolean } | null>(null);
  const [settings, setSettings] = useState(false);
  const [toast, setToast] = useState<{ msg: string; id: number } | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const appRef = useRef<HTMLDivElement>(null);

  useEffect(() => { saveLeads(leads); }, [leads]);

  const notify = useCallback((msg: string) => setToast({ msg, id: Date.now() }), []);

  /* ---------- n8n ---------- */
  const remoteOk = (n: number) => setSync({ state: 'ok', text: `n8n · ${n} leads` });
  const loadFromRemote = useCallback(async (c: SyncConfig) => {
    if (!c.url) { setSync({ state: 'local', text: 'Salvo neste navegador' }); return; }
    setSync({ state: 'loading', text: 'Sincronizando…' });
    try {
      const data = await fetchRemote(c);
      captureLayout();
      setLeads(data); remoteOk(data.length);
    } catch (e) {
      setSync({ state: 'err', text: 'n8n offline · usando local' });
      notify('Não consegui ler o n8n: ' + (e as Error).message);
    }
  }, [notify]);
  useEffect(() => { loadFromRemote(cfg); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const push = (lead: Partial<Lead>, action: 'update' | 'delete' = 'update') => {
    if (!cfg.url) return;
    pushRemote(cfg, lead, action)
      .then(() => setSync(s => ({ ...s, state: 'ok' })))
      .catch(e => { setSync({ state: 'err', text: 'Erro ao gravar no n8n' }); notify('Não gravou no n8n: ' + e.message); });
  };

  /* ---------- ações ---------- */
  const moveLead = (id: string, stage: StageId) => {
    const l = leads.find(x => x.ID === id); if (!l) return;
    const moved = { ...l, ETAPA: stage, Valor: stage === 'ganho' && !l.Valor ? String(PRICE) : l.Valor };
    setLeads(ls => [moved, ...ls.filter(x => x.ID !== id)]); // vai pro topo da coluna
    push({ ID: id, ETAPA: moved.ETAPA, ...(moved.Valor !== l.Valor ? { Valor: moved.Valor } : {}) }); // só o que mudou: não sobrescreve o que o SDR gravou
    notify(`${moved.Empresa || 'Lead'} → ${STAGES.find(s => s.id === stage)!.name}`);
  };

  const saveLead = (lead: Lead) => {
    const prev = leads.find(l => l.ID === lead.ID);
    if (prev && stageOf(prev) !== stageOf(lead)) { prepareFly(lead.ID); captureLayout(lead.ID); }
    else captureLayout();
    setLeads(ls => {
      if (!prev) return [lead, ...ls];
      const rest = ls.filter(l => l.ID !== lead.ID);
      return stageOf(prev) !== stageOf(lead) ? [lead, ...rest] : ls.map(l => (l.ID === lead.ID ? lead : l));
    });
    // só os campos alterados (o SDR também grava na planilha: mandar o lead inteiro desfaria o que ele mudou)
    const diff = prev ? Object.fromEntries(Object.entries(lead).filter(([k, v]) => v !== (prev as Record<string, string>)[k])) : lead;
    if (Object.keys(diff).length) push({ ...diff, ID: lead.ID });
    notify(prev ? 'Lead salvo' : 'Lead criado');
  };

  const deleteLead = (id: string) => {
    captureLayout(id);
    setLeads(ls => ls.filter(l => l.ID !== id));
    push({ ID: id }, 'delete');
    notify('Lead excluído');
  };

  const onImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]; e.target.value = '';
    if (!file) return;
    const r = importCSV(leads, await file.text(), file.name.replace(/\.csv$/i, ''));
    if (r.error) return notify(r.error);
    captureLayout();
    setLeads(r.leads);
    notify(`${r.added} novos · ${r.updated} completados · ${r.skipped} duplicados`);
  };

  const loadDemo = () => { captureLayout(); setLeads(demoLeads()); notify('Exemplo carregado — apague em Configurações'); };

  /* ---------- filtros ---------- */
  const filtered = useMemo(() => {
    const nq = norm(q);
    return leads.filter(l =>
      (!nicho || l.Nicho === nicho) && (!estado || l.Estado === estado) && (!wa || (l.WhatsApp || '?') === wa) &&
      (!nq || norm([l.Empresa, l.Contato, l.Telefone, l.Cidade, l.Estado, l.Nicho, l.Observacoes].join(' ')).includes(nq)));
  }, [leads, q, nicho, estado, wa]);
  const options = (k: 'Nicho' | 'Estado') => [...new Set(leads.map(l => l[k]).filter(Boolean))].sort();
  const hasFilter = !!(q || nicho || estado || wa);
  const filterSet = <T,>(fn: (v: T) => void) => (v: T) => { captureLayout(); fn(v); };
  const clearFilters = () => { captureLayout(); setQ(''); setNicho(''); setEstado(''); setWa(''); };

  /* ---------- KPIs ---------- */
  const kpi = useMemo(() => {
    const c = (...ids: StageId[]) => leads.filter(l => ids.includes(stageOf(l))).length;
    const contacted = c('abordado', 'followup', 'respondeu', 'interessado', 'proposta', 'ganho') +
      leads.filter(l => stageOf(l) === 'perdido' && Number(l.Tentativas) > 0).length;
    const replied = c('respondeu', 'interessado', 'proposta', 'ganho') +
      leads.filter(l => stageOf(l) === 'perdido' && l.OptOut === 'SIM').length;
    const won = leads.filter(l => stageOf(l) === 'ganho');
    return {
      total: leads.length, ready: c('qualificado'), contacted,
      rate: contacted ? Math.round((replied / contacted) * 100) : 0,
      hot: c('interessado', 'proposta'), won: won.length,
      revenue: won.reduce((a, l) => a + (Number(l.Valor) || PRICE), 0),
    };
  }, [leads]);

  /* ---------- entrada da página ---------- */
  useLayoutEffect(() => {
    if (reduceMotion()) return;
    const ctx = gsap.context(() => {
      gsap.from('.topbar > *', { y: -10, opacity: 0, duration: 0.6, ease: 'power3.out', stagger: 0.06 });
      gsap.from('.kpi', { y: 16, opacity: 0, duration: 0.7, ease: 'power3.out', stagger: 0.05, delay: 0.1 });
      gsap.from('.toolbar', { y: 10, opacity: 0, duration: 0.6, ease: 'power3.out', delay: 0.25 });
    }, appRef);
    return () => ctx.revert();
  }, []);

  /* ---------- indicador das abas ---------- */
  const tabsRef = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const wrap = tabsRef.current; if (!wrap) return;
    const btn = wrap.querySelector<HTMLElement>(`[data-tab="${tab}"]`)!;
    const pill = wrap.querySelector<HTMLElement>('.tabs-pill')!;
    gsap.to(pill, { x: btn.offsetLeft, width: btn.offsetWidth, duration: reduceMotion() ? 0 : 0.5, ease: 'expo.out' });
  }, [tab]);

  const switchTab = (t: Tab) => {
    if (t === tab) return;
    const view = appRef.current?.querySelector('.view');
    if (!view || reduceMotion()) return setTab(t);
    gsap.to(view, { opacity: 0, y: 8, duration: 0.18, ease: 'power2.in', onComplete: () => {
      setTab(t);
      requestAnimationFrame(() => gsap.fromTo(appRef.current!.querySelector('.view'), { opacity: 0, y: 8 }, { opacity: 1, y: 0, duration: 0.4, ease: 'power3.out' }));
    } });
  };

  return (
    <div className="app" ref={appRef}>
      <header className="topbar">
        <a className="brand" href="/" aria-label="Remaking Agency">
          <img src={logo} alt="" width={30} height={30} />
          <span><b>Remaking</b><small>Pipeline SDR</small></span>
        </a>

        <div className="tabs" ref={tabsRef} role="tablist">
          <span className="tabs-pill" />
          <button role="tab" data-tab="board" aria-selected={tab === 'board'} onClick={() => switchTab('board')}><LayoutGrid size={15} /> Pipeline</button>
          <button role="tab" data-tab="overview" aria-selected={tab === 'overview'} onClick={() => switchTab('overview')}><PieChart size={15} /> Visão geral</button>
        </div>

        <div className="top-actions">
          <button className={`sync sync-${sync.state}`} onClick={() => (cfg.url ? loadFromRemote(cfg) : setSettings(true))} title={cfg.url ? 'Sincronizar agora' : 'Conectar ao n8n'}>
            <i />{sync.state === 'loading' ? <RefreshCw size={13} className="spin" /> : null}<span>{sync.text}</span>
          </button>
          <button className="icon-btn" onClick={() => fileRef.current?.click()} title="Importar CSV"><Upload size={17} /></button>
          <button className="icon-btn" onClick={() => exportCSV(leads)} title="Exportar CSV" disabled={!leads.length}><Download size={17} /></button>
          <button className="icon-btn" onClick={() => setSettings(true)} title="Configurações"><Settings size={17} /></button>
          <button className="btn primary" onClick={() => setOpen({ lead: blankLead(), isNew: true })}><Plus size={16} /><span className="hide-sm">Novo lead</span></button>
        </div>
        <input ref={fileRef} type="file" accept=".csv,text/csv" hidden onChange={onImport} />
      </header>

      <section className="kpis" aria-label="Indicadores">
        <Kpi label="Leads na base" value={kpi.total} />
        <Kpi label="Prontos p/ disparo" value={kpi.ready} hint="qualificados" />
        <Kpi label="Abordados" value={kpi.contacted} />
        <Kpi label="Taxa de resposta" value={kpi.rate} format={n => `${Math.round(n)}%`} />
        <Kpi label="Quentes" value={kpi.hot} hint="prévia ou proposta" />
        <Kpi label="Receita" value={kpi.revenue} format={n => money(Math.round(n))} hint={`${kpi.won} ${kpi.won === 1 ? 'site fechado' : 'sites fechados'}`} accent />
      </section>

      <section className="toolbar">
        <label className="search">
          <Search size={16} />
          <input value={q} onChange={e => filterSet(setQ)(e.target.value)} placeholder="Buscar empresa, contato, telefone, cidade…" />
          {q && <button onClick={() => filterSet(setQ)('')} aria-label="Limpar busca"><X size={14} /></button>}
        </label>
        <div className="selects">
          <Select value={nicho} onChange={filterSet(setNicho)} label="Nicho" options={options('Nicho')} />
          <Select value={estado} onChange={filterSet(setEstado)} label="Estado" options={options('Estado')} />
          <Select value={wa} onChange={filterSet(setWa)} label="WhatsApp" options={['SIM', 'NAO', '?']} names={{ SIM: 'Tem', NAO: 'Não tem', '?': 'Não validado' }} />
          {hasFilter && <button className="btn ghost sm" onClick={clearFilters}>Limpar</button>}
        </div>
        <span className="count">{hasFilter ? `${filtered.length} de ${leads.length}` : `${leads.length} leads`}</span>
      </section>

      <main className="view">
        {!leads.length ? (
          <div className="empty">
            <div className="empty-icon"><Inbox size={26} /></div>
            <h2>Nenhum lead ainda</h2>
            <p>Importe uma lista em CSV (Outscraper, Google Sheets, Excel) — o pipeline reconhece as colunas sozinho e ignora telefones duplicados.</p>
            <div className="empty-actions">
              <button className="btn primary" onClick={() => fileRef.current?.click()}><Upload size={16} /> Importar CSV</button>
              <button className="btn ghost" onClick={loadDemo}><Sparkles size={16} /> Ver com exemplo</button>
            </div>
          </div>
        ) : tab === 'board' ? (
          <Board leads={filtered} onOpen={id => setOpen({ lead: leads.find(l => l.ID === id)!, isNew: false })} onMove={moveLead} />
        ) : (
          <Overview leads={filtered} onOpen={id => setOpen({ lead: leads.find(l => l.ID === id)!, isNew: false })} />
        )}
      </main>

      {open && (
        <LeadDrawer key={open.lead.ID} lead={open.lead} isNew={open.isNew}
          onClose={() => setOpen(null)} onSave={saveLead} onDelete={deleteLead} />
      )}

      {settings && (
        <SettingsModal cfg={cfg} onClose={() => setSettings(false)}
          onSave={c => { setCfg(c); saveConfig(c); setSettings(false); loadFromRemote(c); }}
          onClear={() => { if (confirm('Apagar TODOS os leads salvos neste navegador? (não mexe na planilha)')) { captureLayout(); setLeads([]); setSettings(false); } }} />
      )}

      {toast && <Toast key={toast.id} msg={toast.msg} />}
    </div>
  );
}

/* ---------------- peças pequenas ---------------- */

function Kpi({ label, value, format = n => String(Math.round(n)), hint, accent }:
  { label: string; value: number; format?: (n: number) => string; hint?: string; accent?: boolean }) {
  const ref = useRef<HTMLElement>(null);
  const cur = useRef({ v: 0 });
  useEffect(() => {
    const el = ref.current!;
    if (reduceMotion()) { cur.current.v = value; el.textContent = format(value); return; }
    const t = gsap.to(cur.current, { v: value, duration: 1.1, ease: 'expo.out', onUpdate: () => { el.textContent = format(cur.current.v); } });
    return () => { t.kill(); };
  }, [value]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div className={`kpi${accent ? ' accent' : ''}`}>
      <span className="kpi-label">{label}</span>
      <strong ref={ref}>{format(0)}</strong>
      {hint && <span className="kpi-hint">{hint}</span>}
    </div>
  );
}

function Select({ value, onChange, label, options, names = {} }:
  { value: string; onChange: (v: string) => void; label: string; options: string[]; names?: Record<string, string> }) {
  return (
    <label className={`select${value ? ' on' : ''}`}>
      <select value={value} onChange={e => onChange(e.target.value)} aria-label={label}>
        <option value="">{label}: todos</option>
        {options.map(o => <option key={o} value={o}>{label}: {names[o] ?? o}</option>)}
      </select>
    </label>
  );
}

function Toast({ msg }: { msg: string }) {
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const tl = gsap.timeline();
    tl.fromTo(ref.current, { y: 24, opacity: 0, scale: 0.96 }, { y: 0, opacity: 1, scale: 1, duration: 0.45, ease: 'back.out(1.6)' })
      .to(ref.current, { y: 12, opacity: 0, duration: 0.35, ease: 'power2.in' }, '+=2.6');
    return () => { tl.kill(); };
  }, []);
  return <div className="toast" ref={ref} role="status">{msg}</div>;
}

function SettingsModal({ cfg, onClose, onSave, onClear }:
  { cfg: SyncConfig; onClose: () => void; onSave: (c: SyncConfig) => void; onClear: () => void }) {
  const [url, setUrl] = useState(cfg.url);
  const [key, setKey] = useState(cfg.key);
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    if (reduceMotion()) return;
    gsap.fromTo(ref.current!.querySelector('.modal-backdrop'), { opacity: 0 }, { opacity: 1, duration: 0.25 });
    gsap.fromTo(ref.current!.querySelector('.modal'), { y: 24, opacity: 0, scale: 0.97 }, { y: 0, opacity: 1, scale: 1, duration: 0.5, ease: 'expo.out' });
  }, []);
  return (
    <div className="modal-root" ref={ref}>
      <div className="modal-backdrop" onClick={onClose} />
      <form className="modal" onSubmit={e => { e.preventDefault(); onSave({ url: url.trim(), key: key.trim() }); }}>
        <header className="drawer-head">
          <div className="drawer-title"><span className="eyebrow">Fase 6</span><h2>Conectar ao n8n</h2></div>
          <button type="button" className="icon-btn" onClick={onClose} aria-label="Fechar"><X size={18} /></button>
        </header>
        <div className="modal-body">
          <p className="muted">Com o webhook do n8n, o pipeline lê e grava direto na planilha <b>REMAKING — LEADS</b>. Sem webhook, os leads ficam salvos só neste navegador.</p>
          <label className="field"><span>URL do webhook</span><input value={url} onChange={e => setUrl(e.target.value)} placeholder="https://seu-n8n.com/webhook/remaking-pipeline" /></label>
          <label className="field"><span>API key (header x-api-key)</span><input type="password" value={key} onChange={e => setKey(e.target.value)} /></label>
        </div>
        <footer className="drawer-foot">
          <button type="button" className="btn ghost danger" onClick={onClear}>Apagar dados locais</button>
          <span className="grow" />
          <button type="button" className="btn ghost" onClick={onClose}>Cancelar</button>
          <button type="submit" className="btn primary">Salvar</button>
        </footer>
      </form>
    </div>
  );
}
