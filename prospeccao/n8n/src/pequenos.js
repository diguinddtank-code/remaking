// Nós de código pequenos do Remaking SDR. Cada bloco começa com "//# Nome do nó" — o build separa.

//# Resposta opt-out
// Lead pediu pra sair: 1 resposta curta no idioma dele e nunca mais recebe nada.
const p = $('Prepara').first().json;
const texto = { en: "No problem, I won't message you again. All the best!", es: 'Sin problema, no te escribo más. ¡Éxitos!', pt: 'Sem problema, não te mando mais nada. Sucesso aí!' }[p.idioma] || "No problem, I won't message you again. All the best!";
return [{ json: {
  Telefone: p.Telefone, texto, digitandoMs: 1200, gravar: p.gravar, avisar: false, avisoTexto: '',
  linha: { Telefone: p.TelefoneSheet, ETAPA: 'perdido', OptOut: 'SIM', ProximoFollowUp: '', UltimoContato: DateTime.now().setZone('America/New_York').toFormat("yyyy-MM-dd'T'HH:mm") },
} }];

//# Erro da IA
// A IA travou: o lead ficou sem resposta. Avisa o Rodrigo pra responder na mão.
const p = $('Prepara').first().json;
const e = $input.first().json.error;
const err = String((e && (e.message || e.description)) || e || 'erro desconhecido').slice(0, 300);
return [{ json: { avisoTexto: [
  '⚠️ *Remaking SDR*: a IA travou e o lead ficou SEM resposta. Responda pelo celular:',
  `🏢 ${p.empresa || p.Nome || '(sem nome)'} · +${p.Telefone}`,
  `💬 ${String(p.mensagem).slice(0, 300)}`,
  `🐞 ${err}`,
].join('\n') } }];

//# Linha p/ planilha
// Entrega só as colunas que mudaram (a planilha atualiza só elas; o resto fica intacto).
return [{ json: $input.first().json.linha }];

//# Analisa erro
// Envio falhou. Número sem WhatsApp (exists:false) não é erro: só marca WhatsApp=NAO e pula o lead.
const it = $('Envio escolhido').first().json;
const e = $input.first().json.error;
const txt = JSON.stringify(e || $input.first().json).toLowerCase();
const semWhatsApp = /exists"?\s*:\s*false|not.?exist|não existe|no existe|is not on whatsapp/.test(txt);
return [{ json: { semWhatsApp, linha: it.semWhatsApp, erro: txt.slice(0, 300), para: it.para } }];

//# Aviso de erros
// 3 erros de envio seguidos: o SDR pausa 6h sozinho e avisa.
const a = $('Analisa erro').first().json;
return [{ json: { avisoTexto: `⛔ *Remaking SDR*: 3 erros seguidos no envio de WhatsApp. Pausei os disparos por 6h.\nÚltimo erro: ${a.erro}\nConfira a instância "remaking" na Evolution (conectada?).` } }];

//# Resumo do dia
// Relatório das 17h (NY): funil, enviados hoje e leads quentes.
const cfg = $('Config').first().json;
const rows = $input.all().map(i => i.json).filter(r => r && r.Telefone);
const enviados = Number($('Conta envios (relatório)').first().json.enviados || 0);
const c = {}; rows.forEach(r => { const e = String(r.ETAPA || 'base').toLowerCase(); c[e] = (c[e] || 0) + 1; });
const hoje = DateTime.now().setZone('America/New_York').toISODate();
const respHoje = rows.filter(r => ['respondeu', 'interessado', 'proposta'].includes(String(r.ETAPA)) && String(r.UltimoContato || '').startsWith(hoje)).length;
const quentes = rows.filter(r => ['interessado', 'proposta'].includes(String(r.ETAPA))).slice(0, 8);
const semWa = rows.filter(r => String(r.WhatsApp).toUpperCase() === 'NAO').length;
return [{ json: { avisoTexto: [
  `📊 *Remaking SDR · ${hoje}*${cfg.TEST_MODE ? ' (MODO TESTE)' : ''}`,
  `Enviados hoje: ${enviados} · conversas hoje: ${respHoje}`,
  `Funil: base ${c.base || 0} · abordados ${(c.abordado || 0) + (c.followup || 0)} · responderam ${c.respondeu || 0} · quentes ${(c.interessado || 0) + (c.proposta || 0)} · ganhos ${c.ganho || 0} · perdidos ${c.perdido || 0}`,
  `Sem WhatsApp (pulados): ${semWa}`,
  quentes.length ? '🔥 Quentes:\n' + quentes.map(r => `• ${r.Empresa} — wa.me/${String(r.Telefone).replace(/\D/g, '')}`).join('\n') : '',
].filter(Boolean).join('\n') } }];
