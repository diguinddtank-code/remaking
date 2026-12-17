#!/usr/bin/env node
// Remaking SDR — ferramenta da Evolution API (v2)
// Config em prospeccao/.env (fora do git):
//   EVOLUTION_URL=https://api.infra-remakingautomacoes.cloud
//   EVOLUTION_API_KEY=sua-chave-global
//   EVOLUTION_INSTANCE=remaking
//
// Uso (na pasta prospeccao):
//   node scripts/evolution.mjs status              -> servidor + instâncias
//   node scripts/evolution.mjs criar               -> cria a instância e abre o QR Code
//   node scripts/evolution.mjs qr                  -> gera QR Code novo (data/qr.html)
//   node scripts/evolution.mjs estado              -> conectado ou não
//   node scripts/evolution.mjs webhook <url>       -> manda mensagens recebidas pro n8n
//   node scripts/evolution.mjs checar <entrada.csv> [saida.csv]
//        -> confere quem tem WhatsApp (coluna Telefone) e grava WhatsApp=SIM/NAO

import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { exec } from 'node:child_process';

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const envFile = join(ROOT, '.env');
if (existsSync(envFile)) {
  for (const line of readFileSync(envFile, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z_]+)\s*=\s*(.*?)\s*$/);
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2].replace(/^["']|["']$/g, '');
  }
}
const URL_BASE = (process.env.EVOLUTION_URL || 'https://api.infra-remakingautomacoes.cloud').replace(/\/+$/, '');
const KEY = process.env.EVOLUTION_API_KEY;
const INST = process.env.EVOLUTION_INSTANCE || 'remaking';

function die(msg) { console.error('✖ ' + msg); process.exit(1); }
function needKey() { if (!KEY) die(`Falta EVOLUTION_API_KEY em ${envFile} (copie de .env.example).`); }

async function api(method, path, body) {
  const res = await fetch(URL_BASE + path, {
    method,
    headers: { 'Content-Type': 'application/json', ...(KEY ? { apikey: KEY } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let data; try { data = JSON.parse(text); } catch { data = text; }
  if (!res.ok) {
    const msg = typeof data === 'object' ? JSON.stringify(data.response?.message ?? data.message ?? data) : data;
    throw new Error(`${method} ${path} → HTTP ${res.status}: ${msg}`);
  }
  return data;
}

function openFile(p) {
  const cmd = process.platform === 'win32' ? `start "" "${p}"` : process.platform === 'darwin' ? `open "${p}"` : `xdg-open "${p}"`;
  exec(cmd);
}

function saveQr(base64, pairingCode) {
  const dir = join(ROOT, 'data'); mkdirSync(dir, { recursive: true });
  const file = join(dir, 'qr.html');
  writeFileSync(file, `<!doctype html><meta charset="utf-8"><title>QR ${INST}</title>
<body style="margin:0;min-height:100vh;display:grid;place-items:center;background:#0d0d10;color:#ececf1;font-family:system-ui">
<div style="text-align:center"><h2 style="font-weight:600">Conectar ${INST}</h2>
<img src="${base64}" style="width:320px;height:320px;background:#fff;padding:12px;border-radius:16px">
<p style="color:#9a9aa8">WhatsApp do número de prospecção → Aparelhos conectados → Conectar aparelho</p>
${pairingCode ? `<p>Ou código de pareamento: <b>${pairingCode}</b></p>` : ''}
<p style="color:#9a9aa8;font-size:13px">O QR expira em ~40s. Se expirar: node scripts/evolution.mjs qr</p></div></body>`);
  return file;
}

async function qr() {
  needKey();
  const r = await api('GET', `/instance/connect/${INST}`);
  if (r?.instance?.state === 'open') return console.log(`✔ ${INST} já está conectada.`);
  if (!r.base64) die('A Evolution não devolveu QR Code: ' + JSON.stringify(r));
  const file = saveQr(r.base64, r.pairingCode);
  console.log(`QR Code salvo em ${file} — abrindo...`);
  openFile(file);
}

function parseCSV(text) {
  text = text.replace(/^﻿/, '');
  const first = text.split(/\r?\n/)[0] || '';
  const delim = (first.match(/;/g) || []).length > (first.match(/,/g) || []).length ? ';' : ',';
  const rows = []; let row = [], f = '', q = false;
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
const cell = v => { v = String(v ?? ''); return /[",\n\r]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v; };
const digits = p => {
  const d = String(p || '').replace(/\D/g, '');
  return d.length === 10 ? '1' + d : d;
};

async function checar(input, output) {
  needKey();
  if (!input) die('Uso: node scripts/evolution.mjs checar <entrada.csv> [saida.csv]');
  const rows = parseCSV(readFileSync(input, 'utf8'));
  const head = rows[0];
  const iTel = head.findIndex(h => /^(telefone|phone|phone number|celular|numero|tel)$/i.test(h.trim()));
  if (iTel < 0) die('Não achei a coluna Telefone/Phone no CSV.');
  let iWa = head.findIndex(h => /^whatsapp$/i.test(h.trim()));
  if (iWa < 0) { head.push('WhatsApp'); iWa = head.length - 1; }

  const nums = [...new Set(rows.slice(1).map(r => digits(r[iTel])).filter(d => d.length >= 11))];
  const result = new Map();
  for (let i = 0; i < nums.length; i += 50) {
    const lote = nums.slice(i, i + 50);
    const r = await api('POST', `/chat/whatsappNumbers/${INST}`, { numbers: lote });
    for (const x of r) result.set(String(x.number).replace(/\D/g, ''), x.exists ? 'SIM' : 'NAO');
    console.log(`  ${Math.min(i + 50, nums.length)}/${nums.length} conferidos`);
    await new Promise(s => setTimeout(s, 1500));
  }
  let sim = 0, nao = 0;
  for (const r of rows.slice(1)) {
    const v = result.get(digits(r[iTel])) || '?';
    r[iWa] = v; if (v === 'SIM') sim++; else if (v === 'NAO') nao++;
  }
  const out = output || input.replace(/\.csv$/i, '') + '-whatsapp.csv';
  writeFileSync(out, '﻿' + rows.map(r => r.map(cell).join(',')).join('\r\n'));
  console.log(`✔ ${sim} com WhatsApp · ${nao} sem · salvo em ${out}`);
}

const [cmd, a1, a2] = process.argv.slice(2);
try {
  switch (cmd) {
    case 'status': {
      const s = await api('GET', '/');
      console.log(`Servidor: ${s.message} (v${s.version})`);
      if (!KEY) { console.log('Sem EVOLUTION_API_KEY no .env — só dá pra ver o servidor.'); break; }
      const list = await api('GET', '/instance/fetchInstances');
      if (!list.length) console.log('Nenhuma instância criada ainda.');
      for (const i of list) console.log(`  • ${i.name ?? i.instance?.instanceName}  ${i.connectionStatus ?? i.instance?.status ?? ''}  ${i.ownerJid ?? ''}`);
      break;
    }
    case 'criar': {
      needKey();
      const r = await api('POST', '/instance/create', { instanceName: INST, integration: 'WHATSAPP-BAILEYS', qrcode: true });
      console.log(`✔ Instância ${INST} criada.`);
      if (r.qrcode?.base64) { const f = saveQr(r.qrcode.base64, r.qrcode.pairingCode); console.log('Abrindo QR Code: ' + f); openFile(f); }
      else await qr();
      break;
    }
    case 'qr': await qr(); break;
    case 'estado': {
      needKey();
      const r = await api('GET', `/instance/connectionState/${INST}`);
      const st = r.instance?.state ?? r.state;
      console.log(st === 'open' ? `✔ ${INST} conectada` : `${INST}: ${st}`);
      break;
    }
    case 'webhook': {
      needKey();
      if (!a1) die('Uso: node scripts/evolution.mjs webhook https://seu-n8n/webhook/remaking-sdr');
      await api('POST', `/webhook/set/${INST}`, { webhook: { enabled: true, url: a1, byEvents: false, base64: false, events: ['MESSAGES_UPSERT'] } });
      console.log(`✔ Webhook de ${INST} → ${a1}`);
      break;
    }
    case 'checar': await checar(a1, a2); break;
    default:
      console.log(readFileSync(fileURLToPath(import.meta.url), 'utf8').split('\n').slice(1, 16).map(l => l.replace(/^\/\/ ?/, '')).join('\n'));
  }
} catch (e) { die(e.message); }
