// Atualiza o workflow do SDR no n8n a partir do build, sem perder as credenciais.
//   node prospeccao/n8n/sobe.cjs
// 1) Lê o workflow no n8n e pega a credencial Evolution que você escolheu em QUALQUER nó (tem que se chamar "Remaking")
//   . 2) Gera o build com elas. 3) Sobe por cima (o liga/desliga continua como está).
const fs = require('fs');
const path = require('path');
const LOCAL = path.join(__dirname, 'config.local.json');
const cfg = JSON.parse(fs.readFileSync(LOCAL, 'utf8'));
const { api } = require(cfg.N8N_API);

(async () => {
  if (!cfg.WORKFLOW_ID) throw new Error('config.local.json sem WORKFLOW_ID');
  const vivo = await api('GET', '/workflows/' + cfg.WORKFLOW_ID);
  const achar = tipo => vivo.nodes.map(n => n.credentials && n.credentials[tipo]).find(c => c && c.id && /^remaking$/i.test(c.name));
  const outras = [...new Set(vivo.nodes.map(n => n.credentials?.evolutionApi?.name).filter(x => x && !/^remaking$/i.test(x)))];
  if (outras.length) console.log('⚠ n8n tinha colocado outra credencial Evolution (' + outras.join(', ') + ') em alguns nós — vou trocar todas por Remaking.');
  const evo = achar('evolutionApi');
  if (evo) {
        cfg.CRED_EVOLUTION = evo;
  }
  fs.writeFileSync(LOCAL, JSON.stringify(cfg, null, 2));

  const { build } = require('./build.cjs');
  const wf = build(cfg);
  for (const n of wf.nodes) {
    if (n.credentials?.evolutionApi && !n.credentials.evolutionApi.id) delete n.credentials;
  }
  await api('PUT', '/workflows/' + cfg.WORKFLOW_ID, { name: wf.name, nodes: wf.nodes, connections: wf.connections, settings: wf.settings });
  console.log(`✔ Subiu ${wf.nodes.length} nós · Evolution: ${evo ? evo.name : 'SEM credencial (escolha "Remaking" em um nó e rode de novo)'} · ativo=${vivo.active}`);
})().catch(e => { console.error('ERRO:', e.message); process.exit(1); });
