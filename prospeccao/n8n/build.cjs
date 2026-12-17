// Gera o workflow ÚNICO "Remaking · SDR (WhatsApp)".
//   node prospeccao/n8n/build.cjs
// Saídas:
//   prospeccao/n8n/remaking-sdr.json        → versão pública (sem telefone; vai pro GitHub)
//   prospeccao/data/remaking-sdr.local.json → versão com seus dados (config.local.json), pra colar/instalar no n8n
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

const DIR = __dirname;
const SRC = path.join(DIR, 'src');
const LOCAL = path.join(DIR, 'config.local.json');
const local = fs.existsSync(LOCAL) ? JSON.parse(fs.readFileSync(LOCAL, 'utf8')) : {};

const COLS = ['ID', 'Empresa', 'Contato', 'Telefone', 'Email', 'WhatsApp', 'Nicho', 'Cidade', 'Estado', 'Site', 'Instagram',
  'NotaSite', 'Score', 'Origem', 'ETAPA', 'Tentativas', 'UltimoContato', 'ProximoFollowUp', 'Valor', 'OptOut',
  'Observacoes', 'Criado', 'Rating', 'Reviews', 'Fuso', 'Idioma', 'Motivo', 'Canal', 'Abordagem'];

const read = f => fs.readFileSync(path.join(SRC, f), 'utf8');
const pequenos = Object.fromEntries(read('pequenos.js').split(/^\/\/# /m).slice(1).map(b => {
  const i = b.indexOf('\n'); return [b.slice(0, i).trim(), b.slice(i + 1).trim() + '\n'];
}));

function build(cfg) {
  const uid = seed => crypto.createHash('md5').update('rmk-sdr-' + seed).digest('hex').replace(/^(.{8})(.{4})(.{4})(.{4})(.{12}).*$/, '$1-$2-$3-$4-$5');
  const CRED = {
    sheets: { googleSheetsOAuth2Api: { id: 'tZTyRYAYezwUZDdX', name: 'Rodrigo Sistema' } },
    redis: { redis: { id: '0fse1ikJ9eN7dZDR', name: 'Redis account' } },
    openai: { openAiApi: { id: '8wRvbHLSC0in8ynI', name: 'OpenAi account' } },
    evo: { evolutionApi: cfg.CRED_EVOLUTION?.id ? cfg.CRED_EVOLUTION : { name: 'Remaking' } },
  };
  const nodes = [];
  const connections = {};
  const node = (name, type, typeVersion, position, parameters, extra = {}) => {
    nodes.push({ id: uid(name), name, type, typeVersion, position, parameters, ...extra });
    return name;
  };
  const link = (from, to, out = 0, type = 'main', toIndex = 0) => {
    connections[from] ??= {};
    connections[from][type] ??= [];
    while (connections[from][type].length <= out) connections[from][type].push([]);
    connections[from][type][out].push({ node: to, type, index: toIndex });
  };
  const chain = (...names) => names.slice(1).forEach((n, i) => link(names[i], n));
  const C = k => `$('Config').first().json.${k}`;

  /* ---------- peças ---------- */
  const code = (name, pos, js, extra) => node(name, 'n8n-nodes-base.code', 2, pos, { jsCode: js }, extra);
  const ifNode = (name, pos, expr, extra) => node(name, 'n8n-nodes-base.if', 2.2, pos, {
    conditions: { options: { caseSensitive: true, leftValue: '', typeValidation: 'loose', version: 2 }, combinator: 'and',
      conditions: [{ id: uid(name + 'c'), leftValue: `={{ ${expr} }}`, rightValue: '', operator: { type: 'boolean', operation: 'true', singleValue: true } }] },
    looseTypeValidation: true, options: {} }, extra);
  const set = (name, pos, fields, include = false) => node(name, 'n8n-nodes-base.set', 3.4, pos, {
    mode: 'manual', includeOtherFields: include, options: {},
    assignments: { assignments: fields.map(([n, v, t = 'string']) => ({ id: uid(name + n), name: n, value: v, type: t })) } });
  const redis = (name, pos, params) => node(name, 'n8n-nodes-base.redis', 1, pos, params, { credentials: CRED.redis, retryOnFail: true, waitBetweenTries: 2000 });
  const sheetDoc = { __rl: true, mode: 'id', value: `={{ ${C('SHEET_ID')} }}` };
  const sheetTab = { __rl: true, mode: 'name', value: `={{ ${C('ABA')} }}` };
  const schema = COLS.map(c => ({ id: c, displayName: c, required: false, defaultMatch: false, display: true, type: 'string', canBeUsedToMatch: true }));
  const sheetsRead = (name, pos, filter, extra = {}, col = 'Telefone') => node(name, 'n8n-nodes-base.googleSheets', 4.7, pos, {
    authentication: 'oAuth2', resource: 'sheet', operation: 'read', documentId: sheetDoc, sheetName: sheetTab,
    ...(filter ? { filtersUI: { values: [{ lookupColumn: col, lookupValue: filter }] } } : {}), options: {} },
  { credentials: CRED.sheets, retryOnFail: true, waitBetweenTries: 2000, ...extra });
  const sheetsWrite = (name, pos, op = 'update', match = 'Telefone') => node(name, 'n8n-nodes-base.googleSheets', 4.7, pos, {
    authentication: 'oAuth2', resource: 'sheet', operation: op, documentId: sheetDoc, sheetName: sheetTab,
    columns: { mappingMode: 'autoMapInputData', value: {}, matchingColumns: [match], schema },
    options: { cellFormat: 'RAW', handlingExtraData: 'ignoreIt' } },
  { credentials: CRED.sheets, retryOnFail: true, waitBetweenTries: 2000 });
  const evoSend = (name, pos, para, texto, delay, extra = {}) => node(name, 'n8n-nodes-evolution-api.evolutionApi', 1, pos, {
    resource: 'messages-api', operation: 'send-text', instanceName: `={{ ${C('INSTANCIA')} }}`,
    remoteJid: para, messageText: texto, options_message: delay ? { delay } : {} }, { credentials: CRED.evo, ...extra });
  const sticky = (name, pos, w, h, content, color) => node(name, 'n8n-nodes-base.stickyNote', 1, pos, { content, width: w, height: h, ...(color ? { color } : {}) });

  /* ================= GATILHOS + CONFIG ================= */
  sticky('Nota · Início', [-1000, -420], 900, 380, [
    '## Remaking · SDR (WhatsApp), persona Rodrigo',
    'Um workflow só. 3 caminhos: **entrada** (lead respondeu no WhatsApp) · **ciclo** (a cada 10 min: 1 abertura ou follow-up, no horário do fuso do lead) · **relatório** (17h NY no meu WhatsApp).',
    '',
    '**Antes de ligar:** 1) credencial **Remaking** em todos os nós Evolution · 2) TEST_MODE=true (manda tudo pro meu número com [TESTE]).',
    'Planilha: REMAKING — LEADS (aba leads). Memória: Redis `rmk_<telefone>`. Código-fonte: github.com/diguinddtank-code/remaking → prospeccao/n8n',
  ].join('\n'), 5);

  node('WhatsApp (Evolution)', 'n8n-nodes-base.webhook', 2, [-1000, 0], { httpMethod: 'POST', path: 'remakingt', options: {} }, { webhookId: uid('wh-remakingt') });
  node('A cada 10 min', 'n8n-nodes-base.scheduleTrigger', 1.2, [-1000, 700], { rule: { interval: [{ field: 'cronExpression', expression: '*/10 8-23 * * *' }] } });
  node('Teste manual', 'n8n-nodes-base.manualTrigger', 1, [-1000, 880], {});
  node('Relatório do dia', 'n8n-nodes-base.scheduleTrigger', 1.2, [-1000, 1500], { rule: { interval: [{ field: 'cronExpression', expression: '50 23 * * *' }] } });
  set('Rota: entrada', [-780, 0], [['rota', 'entrada']]);
  set('Rota: ciclo', [-780, 700], [['rota', 'ciclo']]);
  set('Rota: teste manual', [-780, 880], [['rota', 'ciclo'], ['manual', true, 'boolean']]);
  set('Rota: relatório', [-780, 1500], [['rota', 'relatorio']]);
  link('WhatsApp (Evolution)', 'Rota: entrada'); link('A cada 10 min', 'Rota: ciclo'); link('Teste manual', 'Rota: teste manual'); link('Relatório do dia', 'Rota: relatório');
  // mesmo que o Teste manual, mas disparável por link (path secreto só no config.local.json)
  node('Teste via link', 'n8n-nodes-base.webhook', 2, [-1000, 1060], { httpMethod: 'POST', path: cfg.TEST_PATH || 'remaking-sdr-teste-TROQUE-ESTE-PATH', options: {} }, { webhookId: uid('wh-teste') });
  link('Teste via link', 'Rota: teste manual');

  set('Config', [-560, 780], [
    ['TEST_MODE', cfg.TEST_MODE ?? true, 'boolean'], ['TEST_NUMBER', cfg.TEST_NUMBER || '__SEU_NUMERO__'], ['TEST_LIMIT', 3, 'number'],
    ['MEU_NUMERO', cfg.MEU_NUMERO || '__SEU_NUMERO__'], ['INSTANCIA', 'remaking'], ['SHEET_ID', cfg.SHEET_ID || '__ID_DA_PLANILHA__'], ['ABA', 'leads'],
    ['DAILY_LIMIT', cfg.DAILY_LIMIT ?? 40, 'number'], ['RAMPA_INICIO', cfg.RAMPA_INICIO || ''], ['SCORE_MIN', 70, 'number'], ['HORA_INICIO', 8, 'number'], ['HORA_FIM', 20, 'number'], ['ESPERA_MAX_SEG', 240, 'number'],
    ['SDR_NOME', 'Rodrigo'], ['PRECO', 400, 'number'], ['PRECO_CHEIO', 997, 'number'],
    ['BUFFER_SEG', 12, 'number'], ['PAUSA_HUMANO_MIN', 720, 'number'],
    ['PIPELINE_KEY', cfg.PIPELINE_KEY || ''],
  ], true);
  link('Rota: entrada', 'Config'); link('Rota: ciclo', 'Config'); link('Rota: teste manual', 'Config'); link('Rota: relatório', 'Config');
  node('Qual rota?', 'n8n-nodes-base.switch', 3.2, [-340, 780], {
    rules: { values: ['entrada', 'ciclo', 'relatorio', 'pipeline'].map(r => ({
      conditions: { options: { caseSensitive: true, leftValue: '', typeValidation: 'strict', version: 2 }, combinator: 'and',
        conditions: [{ id: uid('rota' + r), leftValue: '={{ $json.rota }}', rightValue: r, operator: { type: 'string', operation: 'equals' } }] },
      renameOutput: true, outputKey: r })) },
    options: {} });
  link('Config', 'Qual rota?');

  /* ================= ENTRADA (lead respondeu) ================= */
  sticky('Nota · Entrada', [-120, -220], 3700, 160, '## 1 · ENTRADA — lead respondeu no WhatsApp\nJunta mensagens picadas (12s) · áudio vira texto · se eu responder pelo celular, a Luna pausa 12h nesse lead · opt-out curto não gasta IA · atualiza a planilha e me avisa quando esquenta.', 4);
  const y = 0;
  code('Lê mensagem', [-120, y], read('le-mensagem.js'));
  link('Qual rota?', 'Lê mensagem', 0);
  ifNode('Ignorar?', [100, y], '$json.ignorar');
  ifNode('Fui eu pelo celular?', [320, y + 100], '$json.fromMe');
  redis('Pausa este lead', [540, y], { operation: 'set', key: `=rmk_pausa_{{ $('Lê mensagem').first().json.Telefone }}`, value: '1', keyType: 'automatic', expire: true, ttl: `={{ ${C('PAUSA_HUMANO_MIN')} * 60 }}` });
  ifNode('Celular (não API)?', [540, y - 100], `$('Lê mensagem').first().json.peloCelular`);
  redis('Lê pausa', [540, y + 200], { operation: 'get', key: `=rmk_pausa_{{ $('Lê mensagem').first().json.Telefone }}`, keyType: 'automatic', propertyName: 'pausa', options: {} });
  ifNode('Pausado?', [760, y + 200], '!!$json.pausa');
  ifNode('É áudio?', [980, y + 200], `$('Lê mensagem').first().json.ehAudio`);
  node('Baixa áudio', 'n8n-nodes-evolution-api.evolutionApi', 1, [1200, y + 100], {
    resource: 'chat-api', operation: 'get-media-base64', instanceName: `={{ ${C('INSTANCIA')} }}`, messageId: `={{ $('Lê mensagem').first().json.msgId }}` }, { credentials: CRED.evo });
  node('Converte áudio', 'n8n-nodes-base.convertToFile', 1.1, [1420, y + 100], { operation: 'toBinary', sourceProperty: 'data.base64', options: { fileName: 'audio.mp3' } });
  node('Transcreve', '@n8n/n8n-nodes-langchain.openAi', 2.1, [1640, y + 100], { resource: 'audio', operation: 'transcribe', options: {} }, { credentials: CRED.openai, retryOnFail: true });
  set('Texto do áudio', [1860, y + 100], [['texto', '={{ $json.text }}']]);
  set('Texto', [1860, y + 300], [['texto', `={{ $('Lê mensagem').first().json.Mensagem }}`]]);
  redis('Guarda no buffer', [2080, y + 200], { operation: 'push', list: `=buf_rmk_{{ $('Lê mensagem').first().json.Telefone }}`, messageData: '={{ $json.texto }}', tail: true });
  redis('Marca última', [2300, y + 200], { operation: 'set', key: `=bufid_rmk_{{ $('Lê mensagem').first().json.Telefone }}`, value: `={{ $('Lê mensagem').first().json.msgId }}`, keyType: 'automatic', expire: true, ttl: 300 });
  node('Espera mensagens picadas', 'n8n-nodes-base.wait', 1.1, [2520, y + 200], { resume: 'timeInterval', amount: `={{ ${C('BUFFER_SEG')} }}`, unit: 'seconds' }, { webhookId: uid('wait-buffer') });
  redis('Lê última', [2740, y + 200], { operation: 'get', key: `=bufid_rmk_{{ $('Lê mensagem').first().json.Telefone }}`, keyType: 'automatic', propertyName: 'ultima', options: {} });
  ifNode('Sou a última?', [2960, y + 200], `String($json.ultima) === $('Lê mensagem').first().json.msgId`);
  redis('Lê buffer', [3180, y + 200], { operation: 'get', key: `=buf_rmk_{{ $('Lê mensagem').first().json.Telefone }}`, keyType: 'list', propertyName: 'buffer', options: {} });
  redis('Limpa buffer', [3400, y + 200], { operation: 'delete', key: `=buf_rmk_{{ $('Lê mensagem').first().json.Telefone }}` });
  link('Lê mensagem', 'Ignorar?');
  link('Ignorar?', 'Fui eu pelo celular?', 1);
  link('Fui eu pelo celular?', 'Celular (não API)?', 0); link('Celular (não API)?', 'Pausa este lead', 0);
  link('Fui eu pelo celular?', 'Lê pausa', 1);
  link('Lê pausa', 'Pausado?'); link('Pausado?', 'É áudio?', 1);
  link('É áudio?', 'Baixa áudio', 0); chain('Baixa áudio', 'Converte áudio', 'Transcreve', 'Texto do áudio', 'Guarda no buffer');
  link('É áudio?', 'Texto', 1); link('Texto', 'Guarda no buffer');
  chain('Guarda no buffer', 'Marca última', 'Espera mensagens picadas', 'Lê última', 'Sou a última?');
  link('Sou a última?', 'Lê buffer', 0); link('Lê buffer', 'Limpa buffer');

  const y2 = 500;
  sticky('Nota · Luna', [-120, y2 - 120], 3700, 100, '### Luna (IA) — responde, qualifica e etiqueta a etapa ([[ETAPA:x]] [[NOTA:y]] no fim; o código tira antes de enviar)', 6);
  redis('Lê contexto teste', [-120, y2], { operation: 'get', key: 'rmk_teste_ctx', keyType: 'automatic', propertyName: 'ctx', options: {} });
  sheetsRead('Busca lead', [100, y2], `={{ $('Lê mensagem').first().json.TelefoneSheet }}`, { alwaysOutputData: true });
  code('Prepara', [320, y2], read('prepara.js'));
  ifNode('Opt-out?', [540, y2], '$json.optout');
  code('Resposta opt-out', [760, y2 - 100], pequenos['Resposta opt-out']);
  node('Luna (IA)', '@n8n/n8n-nodes-langchain.agent', 1.9, [760, y2 + 100], {
    promptType: 'define', text: '={{ $json.agentInput }}', options: { systemMessage: '=' + read('luna-prompt.txt') } }, { onError: 'continueErrorOutput' });
  node('OpenAI Chat Model', '@n8n/n8n-nodes-langchain.lmChatOpenAi', 1.3, [700, y2 + 320], {
    model: { __rl: true, value: cfg.MODELO || 'gpt-6-luna', mode: 'id' }, builtInTools: {}, options: {} }, { credentials: CRED.openai, retryOnFail: true });  // Luna não aceita temperature (só o padrão)
  node('Redis Chat Memory', '@n8n/n8n-nodes-langchain.memoryRedisChat', 1.5, [880, y2 + 320], {
    sessionIdType: 'customKey', sessionKey: `=rmk_{{ $('Prepara').first().json.Telefone }}`, contextWindowLength: 12 }, { credentials: CRED.redis });
  link('OpenAI Chat Model', 'Luna (IA)', 0, 'ai_languageModel'); link('Redis Chat Memory', 'Luna (IA)', 0, 'ai_memory');
  code('Pós IA', [1060, y2], read('pos-ia.js'));
  code('Erro da IA', [1060, y2 + 220], pequenos['Erro da IA']);
  ifNode('Tem texto?', [1280, y2 - 100], '!$json.semTexto && !!$json.texto');
  evoSend('Responde', [1500, y2 - 100], '={{ $json.Telefone }}', '={{ $json.texto }}', '={{ $json.digitandoMs }}', { retryOnFail: true, waitBetweenTries: 3000 });
  ifNode('Grava na planilha?', [1280, y2 + 60], '$json.gravar', { executeOnce: true });
  code('Linha p/ planilha', [1500, y2 + 60], pequenos['Linha p/ planilha']);
  sheetsWrite('Atualiza lead', [1720, y2 + 60], 'appendOrUpdate');
  ifNode('Avisar Rodrigo?', [1280, y2 + 220], '$json.avisar', { executeOnce: true });
  link('Limpa buffer', 'Lê contexto teste'); chain('Lê contexto teste', 'Busca lead', 'Prepara', 'Opt-out?');
  link('Opt-out?', 'Resposta opt-out', 0); link('Opt-out?', 'Luna (IA)', 1);
  link('Luna (IA)', 'Pós IA', 0); link('Luna (IA)', 'Erro da IA', 1);
  for (const from of ['Pós IA', 'Resposta opt-out']) { link(from, 'Tem texto?'); link(from, 'Grava na planilha?'); link(from, 'Avisar Rodrigo?'); }
  link('Tem texto?', 'Responde', 0);
  link('Grava na planilha?', 'Linha p/ planilha', 0); link('Linha p/ planilha', 'Atualiza lead');

  /* ================= ME AVISA (compartilhado) ================= */
  evoSend('Me avisa', [1720, y2 + 300], `={{ ${C('MEU_NUMERO')} }}`, '={{ $json.avisoTexto }}', null, { retryOnFail: true });
  link('Avisar Rodrigo?', 'Me avisa', 0); link('Erro da IA', 'Me avisa');

  /* ================= CICLO (disparo + follow-up) ================= */
  const y3 = 1000;
  sticky('Nota · Ciclo', [-120, y3 - 140], 3700, 120, '## 2 · CICLO, a cada 10 min das 8h às 00h (Brasília), todo dia\nNo máximo 1 WhatsApp por rodada, só quando são 8h–20h no fuso do lead · checa 10 números de uma vez: sem WhatsApp = marcado NAO e sai da fila · follow-up D+2 e D+5 · 3 sem resposta = perdido · 3 erros seguidos = pausa 6h e me avisa · TEST_MODE manda pro meu número com [TESTE].', 3);
  redis('Lê pausa geral', [-120, y3], { operation: 'get', key: 'rmk_pausa_geral', keyType: 'automatic', propertyName: 'pausa', options: {} });
  redis('Conta envios', [100, y3], { operation: 'get', key: `={{ ${C('TEST_MODE')} ? 'rmk_teste_' : 'rmk_env_' }}{{ $now.setZone('America/Sao_Paulo').toFormat('yyyyMMdd') }}`, keyType: 'automatic', propertyName: 'enviados', options: {} });
  sheetsRead('Lê leads', [320, y3], null);
  code('Seleciona', [540, y3], read('seleciona.js'));
  node('Ação', 'n8n-nodes-base.switch', 3.2, [760, y3], {
    rules: { values: ['whatsapp', 'encerrar'].map(a => ({
      conditions: { options: { caseSensitive: true, leftValue: '', typeValidation: 'strict', version: 2 }, combinator: 'and',
        conditions: [{ id: uid('acao' + a), leftValue: '={{ $json.acao }}', rightValue: a, operator: { type: 'string', operation: 'equals' } }] },
      renameOutput: true, outputKey: a })) }, options: {} });
  link('Qual rota?', 'Lê pausa geral', 1); chain('Lê pausa geral', 'Conta envios', 'Lê leads', 'Seleciona', 'Ação');

  node('Checa WhatsApp', 'n8n-nodes-evolution-api.evolutionApi', 1, [980, y3 - 100], {
    resource: 'chat-api', operation: 'check-number', instanceName: `={{ ${C('INSTANCIA')} }}`, numbers: "={{ $json.opcoes.map(o => o.digitos).join(',') }}" },
  { credentials: CRED.evo, onError: 'continueRegularOutput', alwaysOutputData: true, retryOnFail: true, waitBetweenTries: 3000 });
  code('Escolhido', [1200, y3 - 100], read('escolhido.js'));
  ifNode('Tem número válido?', [1420, y3 - 100], '$json.temEscolhido');
  ifNode('Tem sem WhatsApp?', [1420, y3 + 340], '$json.semWa.length > 0');
  code('Linhas sem WhatsApp', [1640, y3 + 340], pequenos['Linhas sem WhatsApp']);
  sheetsWrite('Tira da fila (sem WhatsApp)', [1860, y3 + 340]);
  ifNode('Checagem falhou?', [1640, y3 + 160], '!$json.checagemOk');
  code('Aviso checagem', [1860, y3 + 260], pequenos['Aviso checagem']);
  node('Espera aleatória', 'n8n-nodes-base.wait', 1.1, [1640, y3 - 100], { resume: 'timeInterval', amount: '={{ $json.esperaSeg }}', unit: 'seconds' }, { webhookId: uid('wait-random') });
  evoSend('Envia WhatsApp', [1860, y3 - 100], `={{ $('Escolhido').first().json.para }}`, `={{ $('Escolhido').first().json.texto }}`, `={{ $('Escolhido').first().json.digitandoMs }}`, { onError: 'continueRegularOutput', alwaysOutputData: true });
  ifNode('Enviou?', [2080, y3 - 100], '$json.success !== false && !$json.error');
  redis('Conta +1', [1640, y3 - 200], { operation: 'incr', key: `={{ ${C('TEST_MODE')} ? 'rmk_teste_' : 'rmk_env_' }}{{ $now.setZone('America/Sao_Paulo').toFormat('yyyyMMdd') }}`, expire: true, ttl: 172800 });
  redis('Zera erros', [1860, y3 - 200], { operation: 'delete', key: 'rmk_erros' });
  redis('Memória da conversa', [2740, y3 - 300], { operation: 'push', list: `=rmk_{{ $('Escolhido').first().json.para }}`, tail: false,
    messageData: `={{ JSON.stringify({ type: 'ai', data: { content: $('Escolhido').first().json.textoMemoria, additional_kwargs: {}, response_metadata: {} } }) }}` });
  ifNode('Modo teste?', [2080, y3 - 200], C('TEST_MODE'));
  redis('Guarda contexto teste', [2520, y3 - 300], { operation: 'set', key: 'rmk_teste_ctx', value: `={{ $('Escolhido').first().json.contextoTeste }}`, keyType: 'automatic', expire: true, ttl: 86400 });
  set('Linha (enviado)', [2520, y3 - 120], [['linha', `={{ $('Escolhido').first().json.linha }}`, 'object']]);
  code('Só a linha (enviado)', [2740, y3 - 120], pequenos['Linha p/ planilha']);
  sheetsWrite('Marca enviado', [2960, y3 - 120]);
  link('Ação', 'Checa WhatsApp', 0); chain('Checa WhatsApp', 'Escolhido');
  link('Escolhido', 'Tem número válido?'); link('Tem número válido?', 'Espera aleatória', 0); link('Espera aleatória', 'Envia WhatsApp');
  link('Escolhido', 'Tem sem WhatsApp?'); link('Tem sem WhatsApp?', 'Linhas sem WhatsApp', 0); link('Linhas sem WhatsApp', 'Tira da fila (sem WhatsApp)');
  link('Tem número válido?', 'Checagem falhou?', 1); link('Checagem falhou?', 'Aviso checagem', 0); link('Aviso checagem', 'Conta erro');
  redis('Limpa memória teste', [2300, y3 - 420], { operation: 'delete', key: `=rmk_{{ $('Escolhido').first().json.para }}` });
  link('Envia WhatsApp', 'Enviou?'); link('Enviou?', 'Conta +1', 0); chain('Conta +1', 'Zera erros', 'Modo teste?');
  // teste: zera a conversa anterior (cada teste é um lead diferente) e guarda qual lead foi simulado
  link('Modo teste?', 'Limpa memória teste', 0); chain('Limpa memória teste', 'Guarda contexto teste', 'Memória da conversa');
  link('Modo teste?', 'Memória da conversa', 1); link('Modo teste?', 'Linha (enviado)', 1); chain('Linha (enviado)', 'Só a linha (enviado)', 'Marca enviado');

  code('Analisa erro', [2300, y3 + 60], pequenos['Analisa erro']);
  ifNode('Sem WhatsApp?', [2520, y3 + 60], '$json.semWhatsApp');
  ifNode('Grava? (sem WhatsApp)', [2740, y3 - 20], `!${C('TEST_MODE')}`);
  code('Só a linha (sem WhatsApp)', [2960, y3 - 20], pequenos['Linha p/ planilha']);
  sheetsWrite('Marca sem WhatsApp', [3180, y3 - 20]);
  redis('Conta erro', [2740, y3 + 160], { operation: 'incr', key: 'rmk_erros', expire: true, ttl: 3600 });
  ifNode('3 erros seguidos?', [2960, y3 + 160], 'Number($json.rmk_erros) >= 3');
  redis('Pausa geral 6h', [3180, y3 + 160], { operation: 'set', key: 'rmk_pausa_geral', value: '1', keyType: 'automatic', expire: true, ttl: 21600 });
  code('Aviso de erros', [3400, y3 + 160], pequenos['Aviso de erros']);
  link('Enviou?', 'Analisa erro', 1); link('Analisa erro', 'Sem WhatsApp?');
  link('Sem WhatsApp?', 'Grava? (sem WhatsApp)', 0); link('Grava? (sem WhatsApp)', 'Só a linha (sem WhatsApp)', 0); link('Só a linha (sem WhatsApp)', 'Marca sem WhatsApp');
  link('Sem WhatsApp?', 'Conta erro', 1); link('Conta erro', '3 erros seguidos?'); link('3 erros seguidos?', 'Pausa geral 6h', 0); link('Pausa geral 6h', 'Aviso de erros'); link('Aviso de erros', 'Me avisa');

  code('Só a linha (encerrar)', [980, y3 + 560], pequenos['Linha p/ planilha'].replace('$input.first().json.linha', '$json.linha').replace('return [{ json: $json.linha }];', 'return $input.all().map(i => ({ json: i.json.linha }));'));
  sheetsWrite('Encerra sem resposta', [1200, y3 + 560]);
  link('Ação', 'Só a linha (encerrar)', 1); link('Só a linha (encerrar)', 'Encerra sem resposta');

  /* ================= RELATÓRIO ================= */
  const y4 = 1800;
  sticky('Nota · Relatório', [-120, y4 - 120], 1600, 100, '## 3 · RELATÓRIO, todo dia 23h50 (Brasília) no meu WhatsApp: funil, enviados, fila e quentes', 7);
  redis('Conta envios (relatório)', [-120, y4], { operation: 'get', key: `={{ ${C('TEST_MODE')} ? 'rmk_teste_' : 'rmk_env_' }}{{ $now.setZone('America/Sao_Paulo').toFormat('yyyyMMdd') }}`, keyType: 'automatic', propertyName: 'enviados', options: {} });
  sheetsRead('Lê leads (relatório)', [100, y4], null);
  code('Resumo do dia', [320, y4], pequenos['Resumo do dia']);
  link('Qual rota?', 'Conta envios (relatório)', 2); chain('Conta envios (relatório)', 'Lê leads (relatório)', 'Resumo do dia');
  link('Resumo do dia', 'Me avisa');

  /* ================= PIPELINE (API do remaking.vercel.app/pipeline) ================= */
  // GET  {url}?action=list            → todos os leads da planilha
  // POST {url} {action:'update', lead} → grava só os campos enviados (casa pelo ID; ID novo = linha nova)
  // POST {url} {action:'delete', lead:{ID}} → apaga a linha
  // Header x-api-key = PIPELINE_KEY. Sem chave configurada, a API fica fechada.
  const y5 = 2200, PPATH = cfg.PIPELINE_PATH || 'remaking-pipeline-TROQUE-ESTE-PATH';
  sticky('Nota · Pipeline', [-1000, y5 - 140], 3000, 110, '## 4 · PIPELINE, API do remaking.vercel.app/pipeline (lista, edita e apaga leads da planilha). Header x-api-key = PIPELINE_KEY.', 6);
  const whOpts = { allowedOrigins: '*' };
  node('Pipeline (lê)', 'n8n-nodes-base.webhook', 2, [-1000, y5], { httpMethod: 'GET', path: PPATH, responseMode: 'responseNode', options: whOpts }, { webhookId: uid('wh-pipe-get') });
  node('Pipeline (grava)', 'n8n-nodes-base.webhook', 2, [-1000, y5 + 180], { httpMethod: 'POST', path: PPATH, responseMode: 'responseNode', options: whOpts }, { webhookId: uid('wh-pipe-post') });
  node('Rota: pipeline', 'n8n-nodes-base.set', 3.4, [-780, y5 + 90], { mode: 'manual', includeOtherFields: true, options: {},
    assignments: { assignments: [{ id: uid('rp1'), name: 'rota', value: 'pipeline', type: 'string' },
      { id: uid('rp2'), name: 'acao', value: "={{ $json.query?.action || $json.body?.action || '' }}", type: 'string' },
      { id: uid('rp3'), name: 'chaveOk', value: "={{ !!$json.headers?.['x-api-key'] }}", type: 'boolean' }] } });
  link('Pipeline (lê)', 'Rota: pipeline'); link('Pipeline (grava)', 'Rota: pipeline'); link('Rota: pipeline', 'Config');
  link('Qual rota?', 'Chave certa?', 3);
  ifNode('Chave certa?', [-120, y5], `String(${C('PIPELINE_KEY')}).length >= 20 && $('Rota: pipeline').first().json.headers['x-api-key'] === ${C('PIPELINE_KEY')}`);
  const resp = (name, pos, body, code = 200) => node(name, 'n8n-nodes-base.respondToWebhook', 1.1, pos, {
    respondWith: 'json', responseBody: `={{ JSON.stringify(${body}) }}`, options: { responseCode: code } });
  resp('Responde 401', [100, y5 + 180], "{ ok: false, erro: 'chave inválida' }", 401);
  link('Chave certa?', 'Responde 401', 1);
  node('Que ação?', 'n8n-nodes-base.switch', 3.2, [100, y5], {
    rules: { values: ['list', 'update', 'delete'].map(a => ({
      conditions: { options: { caseSensitive: true, leftValue: '', typeValidation: 'strict', version: 2 }, combinator: 'and',
        conditions: [{ id: uid('acao' + a), leftValue: "={{ $('Rota: pipeline').first().json.acao }}", rightValue: a, operator: { type: 'string', operation: 'equals' } }] },
      renameOutput: true, outputKey: a })) },
    options: { fallbackOutput: 'extra' } });
  link('Chave certa?', 'Que ação?', 0);
  // list
  sheetsRead('Lê leads (pipeline)', [320, y5 - 120], null, { alwaysOutputData: true });
  node('Responde lista', 'n8n-nodes-base.respondToWebhook', 1.1, [540, y5 - 120], {
    respondWith: 'json', responseBody: "={{ JSON.stringify($input.all().map(i => i.json).filter(l => l.ID).map(({ row_number, ...l }) => l)) }}", options: {} });
  link('Que ação?', 'Lê leads (pipeline)', 0); link('Lê leads (pipeline)', 'Responde lista');
  // update (só os campos que vieram)
  code('Campos do pipeline', [320, y5], `const COLS = ${JSON.stringify(COLS)};
const l = $('Rota: pipeline').first().json.body?.lead || {};
if (!l.ID) return [{ json: { semId: true } }];
return [{ json: Object.fromEntries(Object.entries(l).filter(([k, v]) => COLS.includes(k) && v !== undefined && v !== null).map(([k, v]) => [k, String(v)])) }];
`);
  ifNode('Tem ID?', [540, y5], '!$json.semId');
  sheetsWrite('Grava lead (pipeline)', [760, y5], 'appendOrUpdate', 'ID');
  resp('Responde ok', [980, y5], '{ ok: true }');
  resp('Responde sem ID', [760, y5 + 160], "{ ok: false, erro: 'lead sem ID' }", 400);
  link('Que ação?', 'Campos do pipeline', 1); chain('Campos do pipeline', 'Tem ID?', 'Grava lead (pipeline)', 'Responde ok'); link('Tem ID?', 'Responde sem ID', 1);
  // delete
  sheetsRead('Acha linha (pipeline)', [320, y5 + 340], "={{ $('Rota: pipeline').first().json.body?.lead?.ID || '__sem_id__' }}", { alwaysOutputData: true }, 'ID');
  ifNode('Achou a linha?', [540, y5 + 340], "Number($json.row_number) >= 2 && $json.ID === $('Rota: pipeline').first().json.body?.lead?.ID");
  node('Apaga linha (pipeline)', 'n8n-nodes-base.googleSheets', 4.7, [760, y5 + 340], {
    authentication: 'oAuth2', resource: 'sheet', operation: 'delete', documentId: sheetDoc, sheetName: sheetTab,
    toDelete: 'rows', startIndex: '={{ $json.row_number }}', numberToDelete: 1 }, { credentials: CRED.sheets });
  resp('Responde apagado', [980, y5 + 340], '{ ok: true }');
  link('Que ação?', 'Acha linha (pipeline)', 2); chain('Acha linha (pipeline)', 'Achou a linha?', 'Apaga linha (pipeline)', 'Responde apagado');
  link('Achou a linha?', 'Responde apagado', 1);
  resp('Responde ação?', [320, y5 + 520], "{ ok: false, erro: 'action deve ser list, update ou delete' }", 400);
  link('Que ação?', 'Responde ação?', 3);

  return {
    name: 'Remaking · SDR (WhatsApp)',
    nodes, connections,
    settings: { executionOrder: 'v1', timezone: 'America/Sao_Paulo', saveManualExecutions: true },
  };
}

if (require.main === module) {
const publico = build({});
const comDados = build(local);
fs.writeFileSync(path.join(DIR, 'remaking-sdr.json'), JSON.stringify(publico, null, 1));
fs.mkdirSync(path.join(DIR, '..', 'data'), { recursive: true });
fs.writeFileSync(path.join(DIR, '..', 'data', 'remaking-sdr.local.json'), JSON.stringify(comDados, null, 1));
console.log(`✔ ${comDados.nodes.length} nós · remaking-sdr.json (público) + data/remaking-sdr.local.json (com seus dados)`);
}
module.exports = { build };
