// Atualiza o workflow do SDR no n8n a partir do build, sem perder as credenciais.
//   node prospeccao/n8n/sobe.cjs
// 1) Lê o workflow no n8n e pega a credencial Evolution que você escolheu em QUALQUER nó (tem que se chamar "Remaking")
//    e a credencial Gmail (se tiver). 2) Gera o build com elas. 3) Sobe por cima (o liga/desliga continua como está).
const fs = require('fs');
const path = require('path');
const LOCAL = path.join(__dirname, 'config.local.json');
const cfg = JSON.parse(fs.readFileSync(LOCAL, 'utf8'));
const { api } = require(cfg.N8N_API);

(async () => {
  if (!cfg.WORKFLOW_ID) throw new Error('config.local.json sem WORKFLOW_ID');
  const vivo = await api('GET', '/workflows/' + cfg.WORKFLOW_ID);
  const achar = tipo => vivo.nodes.map(n => n.credentials && n.credentials[tipo]).find(c => c && c.id);
  const evo = achar('evolutionApi');
  const gmail = achar('gmailOAuth2');
  if (evo) {
    if (!/remaking/i.test(evo.name)) throw new Error(`Credencial Evolution "${evo.name}" não é a da Remaking — parei pra não mandar do número errado.`);
    cfg.CRED_EVOLUTION = evo;
  }
  if (gmail) cfg.CRED_GMAIL = gmail;
  fs.writeFileSync(LOCAL, JSON.stringify(cfg, null, 2));

  const { build } = require('./build.cjs');
  const wf = build(cfg);
  for (const n of wf.nodes) {
    if (n.credentials?.evolutionApi && !n.credentials.evolutionApi.id) delete n.credentials;
    else if (n.credentials?.gmailOAuth2 && !n.credentials.gmailOAuth2.id) delete n.credentials;
  }
  await api('PUT', '/workflows/' + cfg.WORKFLOW_ID, { name: wf.name, nodes: wf.nodes, connections: wf.connections, settings: wf.settings });
  console.log(`✔ Subiu ${wf.nodes.length} nós · Evolution: ${evo ? evo.name : 'SEM credencial (escolha "Remaking" em um nó e rode de novo)'} · Gmail: ${gmail ? gmail.name : 'sem (email desligado)'} · ativo=${vivo.active}`);
})().catch(e => { console.error('ERRO:', e.message); process.exit(1); });
