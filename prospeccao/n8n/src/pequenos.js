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
const it = $('Escolhido').first().json;
const e = $input.first().json.error;
const txt = JSON.stringify(e || $input.first().json).toLowerCase();
const semWhatsApp = /exists\\*"?\s*:\s*false|not.?exist|não existe|no existe|is not on whatsapp/.test(txt);
return [{ json: { semWhatsApp, linha: it.semWhatsApp, erro: txt.slice(0, 300), para: it.para } }];

//# Linhas sem WhatsApp
// Números que a Evolution disse que NÃO têm WhatsApp: marca WhatsApp=NAO (saem da fila pra sempre).
return $input.first().json.semWa.map(l => ({ json: l }));

//# Aviso checagem
// A checagem de números falhou (Evolution fora do ar / desconectada): não mandou nada nessa rodada.
return [{ json: { erro: $input.first().json.erroChecagem } }];

//# Aviso de erros
// 3 erros de envio seguidos: o SDR pausa 6h sozinho e avisa.
let erro = '';
try { erro = $('Analisa erro').first().json.erro; } catch (e) {}
if (!erro) { try { erro = 'checagem de números falhou: ' + $('Aviso checagem').first().json.erro; } catch (e) { erro = '?'; } }
return [{ json: { avisoTexto: `⛔ *Remaking SDR*: 3 erros seguidos no envio de WhatsApp. Pausei os disparos por 6h.\nÚltimo erro: ${erro}\nConfira a instância "remaking" na Evolution (conectada?).` } }];

//# Resumo do dia
// Relatório das 17h (NY): funil, enviados hoje e leads quentes.
const cfg = $('Config').first().json;
const rows = $input.all().map(i => i.json).filter(r => r && r.Telefone);
const enviados = Number($('Conta envios (relatório)').first().json.enviados || 0);
const c = {}; rows.forEach(r => { const e = String(r.ETAPA || 'base').toLowerCase(); c[e] = (c[e] || 0) + 1; });
const hoje = DateTime.now().setZone('America/Sao_Paulo').toISODate();
const respHoje = rows.filter(r => ['respondeu', 'interessado', 'proposta'].includes(String(r.ETAPA)) && String(r.UltimoContato || '').startsWith(hoje)).length;
const quentes = rows.filter(r => ['interessado', 'proposta'].includes(String(r.ETAPA))).slice(0, 8);
const semWa = rows.filter(r => String(r.WhatsApp).toUpperCase() === 'NAO').length;
return [{ json: { avisoTexto: [
  `📊 *Remaking SDR · ${hoje}*${cfg.TEST_MODE ? ' (MODO TESTE)' : ''}`,
  `Na fila (Score ≥ ${cfg.SCORE_MIN}, nunca abordados): ${rows.filter(r => ['base', 'qualificado'].includes(String(r.ETAPA || 'base')) && Number(r.Score) >= Number(cfg.SCORE_MIN) && String(r.WhatsApp).toUpperCase() !== 'NAO').length}`,
  `Enviados hoje: ${enviados} · conversas hoje: ${respHoje}`,
  `Funil: base ${c.base || 0} · abordados ${(c.abordado || 0) + (c.followup || 0)} · responderam ${c.respondeu || 0} · quentes ${(c.interessado || 0) + (c.proposta || 0)} · ganhos ${c.ganho || 0} · perdidos ${c.perdido || 0}`,
  `Sem WhatsApp (tirados da fila): ${semWa}`,
  (() => { const m = {}; rows.filter(r => r.Abordagem).forEach(r => { const k = r.Abordagem; m[k] ??= [0, 0]; m[k][0]++; if (['respondeu', 'interessado', 'proposta', 'ganho'].includes(String(r.ETAPA)) || String(r.OptOut).toUpperCase() === 'SIM') m[k][1]++; });
    const l = Object.entries(m).sort((a, b) => b[1][1] / b[1][0] - a[1][1] / a[1][0]); return l.length ? '🧪 Resposta por abordagem:\n' + l.map(([k, [n, r]]) => `• ${k}: ${r}/${n} (${Math.round(100 * r / n)}%)`).join('\n') : ''; })(),
  quentes.length ? '🔥 Quentes:\n' + quentes.map(r => `• ${r.Empresa} — wa.me/${String(r.Telefone).replace(/\D/g, '')}`).join('\n') : '',
].filter(Boolean).join('\n') } }];
