// Camada de dados do Pipeline SDR — mesmas colunas da planilha "REMAKING — LEADS"
// (ver prospeccao/pipeline/schema.md). Fica no navegador (localStorage) e, na Fase 6,
// sincroniza com o n8n via webhook.

export const FIELDS = [
  'ID', 'Empresa', 'Contato', 'Telefone', 'Email', 'WhatsApp', 'Nicho', 'Cidade', 'Estado', 'Site', 'Instagram',
  'NotaSite', 'Score', 'Origem', 'ETAPA', 'Tentativas', 'UltimoContato', 'ProximoFollowUp', 'Valor', 'OptOut',
  'Observacoes', 'Criado', 'Rating', 'Reviews', 'Fuso', 'Idioma', 'Motivo', 'Canal', 'Abordagem',
] as const;
export type Field = (typeof FIELDS)[number];
export type Lead = Record<Field, string>;

export type StageId =
  | 'base' | 'qualificado' | 'abordado' | 'followup' | 'respondeu'
  | 'interessado' | 'proposta' | 'ganho' | 'perdido';

export const STAGES: { id: StageId; name: string; color: string; hint: string }[] = [
  { id: 'base',        name: 'Base',        color: '#71717a', hint: 'Importado, ainda sem filtro' },
  { id: 'qualificado', name: 'Qualificado', color: '#6366f1', hint: 'BR + WhatsApp + site fraco' },
  { id: 'abordado',    name: 'Abordado',    color: '#8b5cf6', hint: 'Recebeu a 1ª mensagem' },
  { id: 'followup',    name: 'Follow-up',   color: '#a78bfa', hint: 'FU1/FU2 sem resposta' },
  { id: 'respondeu',   name: 'Respondeu',   color: '#38bdf8', hint: 'Respondeu alguma coisa' },
  { id: 'interessado', name: 'Interessado', color: '#fbbf24', hint: 'Pediu a prévia grátis' },
  { id: 'proposta',    name: 'Proposta',    color: '#fb923c', hint: 'Prévia + US$ 400 enviados' },
  { id: 'ganho',       name: 'Ganho',       color: '#34d399', hint: 'Pagou' },
  { id: 'perdido',     name: 'Perdido',     color: '#f87171', hint: 'Sem resposta, recusou ou opt-out' },
];
export const stageById = (id: string) => STAGES.find(s => s.id === id) ?? STAGES[0];

export const PRICE = 400;
const LS_LEADS = 'rmk_leads_v1';
const LS_CFG = 'rmk_cfg_v1';

export const norm = (s: unknown) =>
  String(s ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();
export const today = () => new Date().toISOString().slice(0, 10);
export const newId = () => 'rmk-' + Date.now().toString(36) + Math.random().toString(36).slice(2, 6);
export const money = (n: number) => 'US$ ' + n.toLocaleString('en-US');

export function normPhone(p: string) {
  const d = String(p || '').replace(/\D/g, '');
  if (!d) return '';
  if (d.length === 10) return '+1' + d;
  return '+' + d;
}
export function prettyPhone(p: string) {
  const d = String(p || '').replace(/\D/g, '');
  if (d.length === 11 && d[0] === '1') return `+1 (${d.slice(1, 4)}) ${d.slice(4, 7)}-${d.slice(7)}`;
  return p;
}

export function blankLead(): Lead {
  const l = Object.fromEntries(FIELDS.map(f => [f, ''])) as Lead;
  l.ID = newId(); l.ETAPA = 'base'; l.WhatsApp = '?'; l.Tentativas = '0'; l.Valor = String(PRICE); l.Criado = today();
  return l;
}
export const stageOf = (l: Lead): StageId => (STAGES.some(s => s.id === l.ETAPA) ? (l.ETAPA as StageId) : 'base');

export function daysSince(iso: string): number | null {
  if (!iso) return null;
  const t = Date.parse(iso);
  return isNaN(t) ? null : Math.max(0, Math.floor((Date.now() - t) / 864e5));
}

/* ---------- storage ---------- */
export function loadLeads(): Lead[] {
  try {
    const raw = JSON.parse(localStorage.getItem(LS_LEADS) || '[]');
    return Array.isArray(raw) ? raw.map((d: Partial<Lead>) => ({ ...blankLead(), ...d })) : [];
  } catch { return []; }
}
export const saveLeads = (leads: Lead[]) => localStorage.setItem(LS_LEADS, JSON.stringify(leads));

export type SyncConfig = { url: string; key: string };
export function loadConfig(): SyncConfig {
  try { return { url: '', key: '', ...JSON.parse(localStorage.getItem(LS_CFG) || '{}') }; }
  catch { return { url: '', key: '' }; }
}
export const saveConfig = (c: SyncConfig) => localStorage.setItem(LS_CFG, JSON.stringify(c));

/* ---------- CSV ---------- */
const ALIASES: Partial<Record<Field, string[]>> = {
  Empresa: ['empresa', 'company', 'business', 'business name', 'nome da empresa', 'name', 'nome', 'title'],
  Contato: ['contato', 'contact', 'owner', 'dono', 'responsavel', 'contact name', 'first_name', 'first name'],
  Telefone: ['telefone', 'phone', 'phone number', 'phone_1', 'celular', 'numero', 'tel', 'fone', 'mobile'],
  Email: ['email', 'e-mail', 'mail'],
  WhatsApp: ['whatsapp', 'tem whatsapp', 'wa'],
  Score: ['score', 'priority score', 'prioridade'],
  Rating: ['rating', 'nota google'],
  Reviews: ['reviews', 'review count'],
  Fuso: ['fuso', 'time_zone', 'timezone'],
  Idioma: ['idioma', 'language', 'lang'],
  Nicho: ['nicho', 'category', 'categoria', 'segmento', 'industry', 'tipo', 'type'],
  Cidade: ['cidade', 'city'],
  Estado: ['estado', 'state', 'uf', 'state_code', 'us_state'],
  Site: ['site', 'website', 'url', 'web', 'site_url'],
  Instagram: ['instagram', 'ig'],
  NotaSite: ['notasite', 'nota site', 'nota'],
  Origem: ['origem', 'source', 'fonte', 'lista'],
  ETAPA: ['etapa', 'stage', 'status'],
  Observacoes: ['observacoes', 'obs', 'notes', 'notas'],
};

export function parseCSV(text: string): string[][] {
  text = text.replace(/^﻿/, '');
  const first = text.split(/\r?\n/)[0] || '';
  const delim = (first.match(/;/g) || []).length > (first.match(/,/g) || []).length ? ';' : ',';
  const rows: string[][] = [];
  let row: string[] = [], f = '', q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) { if (c === '"') { if (text[i + 1] === '"') { f += '"'; i++; } else q = false; } else f += c; }
    else if (c === '"') q = true;
    else if (c === delim) { row.push(f); f = ''; }
    else if (c === '\n' || c === '\r') { if (c === '\r' && text[i + 1] === '\n') i++; row.push(f); rows.push(row); row = []; f = ''; }
    else f += c;
  }
  if (f !== '' || row.length) { row.push(f); rows.push(row); }
  return rows.filter(r => r.some(x => x.trim() !== ''));
}

function mapHeader(h: string): Field | null {
  const n = norm(h);
  const exact = FIELDS.find(f => norm(f) === n);
  if (exact) return exact;
  for (const [f, al] of Object.entries(ALIASES)) if (al!.includes(n)) return f as Field;
  return null;
}

export type ImportResult = { leads: Lead[]; added: number; updated: number; skipped: number; error?: string };

export function importCSV(current: Lead[], text: string, source: string): ImportResult {
  const rows = parseCSV(text);
  if (rows.length < 2) return { leads: current, added: 0, updated: 0, skipped: 0, error: 'CSV vazio' };
  const map = rows[0].map(mapHeader);
  if (!map.includes('Telefone') && !map.includes('Empresa'))
    return { leads: current, added: 0, updated: 0, skipped: 0, error: 'Não achei colunas de Empresa/Telefone no CSV' };

  const leads = current.map(l => ({ ...l }));
  const byId = new Map(leads.map(l => [l.ID, l]));
  const byPhone = new Map(leads.filter(l => l.Telefone).map(l => [l.Telefone, l]));
  let added = 0, updated = 0, skipped = 0;

  for (const r of rows.slice(1)) {
    const d: Partial<Lead> = {};
    map.forEach((f, i) => { if (f && !d[f] && r[i] !== undefined && r[i].trim() !== '') d[f] = r[i].trim(); });
    if (d.Telefone) d.Telefone = normPhone(d.Telefone);
    if (d.WhatsApp) {
      const w = norm(d.WhatsApp);
      d.WhatsApp = ['sim', 's', 'yes', 'y', 'true', '1'].includes(w) ? 'SIM' : ['nao', 'n', 'no', 'false', '0'].includes(w) ? 'NAO' : '?';
    }
    if (d.ETAPA) { const e = norm(d.ETAPA); if (STAGES.some(s => s.id === e)) d.ETAPA = e; else delete d.ETAPA; }
    if (!d.Empresa && !d.Telefone) { skipped++; continue; }

    const ex = (d.ID && byId.get(d.ID)) || (d.Telefone && byPhone.get(d.Telefone));
    if (ex) {
      let changed = false;
      for (const [k, v] of Object.entries(d)) if (!ex[k as Field]) { ex[k as Field] = v as string; changed = true; }
      changed ? updated++ : skipped++;
    } else {
      const l = { ...blankLead(), ...d } as Lead;
      if (!l.Origem) l.Origem = source;
      leads.push(l); byId.set(l.ID, l); if (l.Telefone) byPhone.set(l.Telefone, l); added++;
    }
  }
  return { leads, added, updated, skipped };
}

export function exportCSV(leads: Lead[]) {
  const cell = (v: string) => (/[",\n\r]/.test(v ?? '') ? '"' + v.replace(/"/g, '""') + '"' : v ?? '');
  const csv = '﻿' + [FIELDS.join(','), ...leads.map(l => FIELDS.map(f => cell(l[f])).join(','))].join('\r\n');
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
  a.download = `remaking-leads-${today()}.csv`;
  a.click();
  URL.revokeObjectURL(a.href);
}

/* ---------- n8n (Fase 6) ---------- */
const headers = (c: SyncConfig) => ({ 'Content-Type': 'application/json', ...(c.key ? { 'x-api-key': c.key } : {}) });

export async function fetchRemote(c: SyncConfig): Promise<Lead[]> {
  const r = await fetch(c.url + (c.url.includes('?') ? '&' : '?') + 'action=list', { headers: headers(c) });
  if (!r.ok) throw new Error('HTTP ' + r.status);
  const data = await r.json();
  if (!Array.isArray(data)) throw new Error('resposta não é uma lista');
  return data.map((d: Partial<Lead>) => ({ ...blankLead(), ...d }));
}
export async function pushRemote(c: SyncConfig, lead: Partial<Lead>, action: 'update' | 'delete' = 'update') {
  const r = await fetch(c.url, { method: 'POST', headers: headers(c), body: JSON.stringify({ action, lead }) });
  if (!r.ok) throw new Error('HTTP ' + r.status);
}

/* ---------- exemplo (só pra ver o pipeline funcionando) ---------- */
export function demoLeads(): Lead[] {
  const rows: [string, string, string, string, string, StageId, string, number?][] = [
    ['Silva Cleaning LLC', 'Marcos', 'Framingham', 'MA', 'cleaning', 'qualificado', 'SIM'],
    ['Costa Remodeling', 'Ana', 'Orlando', 'FL', 'construcao', 'abordado', 'SIM', 1],
    ['BR Pavers', 'Diego', 'Marietta', 'GA', 'construcao', 'followup', 'SIM', 4],
    ['Bella Nails Studio', 'Juliana', 'Newark', 'NJ', 'beleza', 'respondeu', 'SIM', 0],
    ['Sabor de Minas', 'Paulo', 'Danbury', 'CT', 'food', 'interessado', 'SIM', 0],
    ['Prime Moving Co', 'Rafael', 'Boca Raton', 'FL', 'transporte', 'proposta', 'SIM', 1],
    ['Lima House Cleaning', 'Carla', 'Marlborough', 'MA', 'cleaning', 'ganho', 'SIM', 2],
    ['Oliveira Floors', 'Bruno', 'Atlanta', 'GA', 'construcao', 'perdido', 'NAO', 9],
    ['Top Clean Services', 'Lucas', 'Pompano Beach', 'FL', 'cleaning', 'base', '?'],
    ['Rocha Painting', 'Felipe', 'Somerville', 'MA', 'construcao', 'qualificado', 'SIM'],
  ];
  return rows.map(([Empresa, Contato, Cidade, Estado, Nicho, ETAPA, WhatsApp, days], i) => {
    const l = blankLead();
    const ago = days !== undefined ? new Date(Date.now() - days * 864e5).toISOString().slice(0, 16) : '';
    return { ...l, ID: `rmk-demo-${i + 1}`, Empresa, Contato, Cidade, Estado, Nicho, ETAPA, WhatsApp,
      Telefone: `+1555000${String(i + 1).padStart(4, '0')}`, Origem: 'exemplo', UltimoContato: ago,
      Tentativas: ETAPA === 'followup' ? '2' : ETAPA === 'abordado' ? '1' : '0' };
  });
}
