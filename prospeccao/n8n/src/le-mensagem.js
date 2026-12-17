// Remaking SDR → nó "Lê mensagem". Lê o webhook da Evolution (instância remaking).
// Mesmo tratamento do CB v2: prefere o número real (@s.whatsapp.net) ao @lid; ignora grupos/status.
const b = $('WhatsApp (Evolution)').first().json.body || {};
const d = b.data || {};
const k = d.key || {};
const evento = String(b.event || '');
const real = [k.remoteJidAlt, k.senderPn, k.participantAlt, k.remoteJid].find(x => /@s\.whatsapp\.net$/.test(String(x || '')));
const Telefone = real ? String(real).replace(/@s\.whatsapp\.net$/, '') : String(k.remoteJid || '').replace(/@.*$/, '');
const m = d.message || {};
const tipo = String(d.messageType || '');
let texto = m.conversation
  || (m.extendedTextMessage && m.extendedTextMessage.text)
  || (m.imageMessage && m.imageMessage.caption)
  || (m.videoMessage && m.videoMessage.caption)
  || (m.buttonsResponseMessage && m.buttonsResponseMessage.selectedDisplayText)
  || (m.listResponseMessage && m.listResponseMessage.title) || '';
if (!texto && ['imageMessage', 'videoMessage', 'documentMessage', 'stickerMessage'].includes(tipo)) texto = '[the lead sent a file/image without text]';
const grupo = /@g\.us$|status@broadcast|@newsletter$/.test(String(k.remoteJid || ''));
const ehAudio = tipo === 'audioMessage';
const fromMe = k.fromMe === true || String(k.fromMe) === 'true';
const origemApp = String(d.source || '');
// Modo teste: só conversa com o número de teste (ninguém mais recebe resposta da Luna)
const cfg = $('Config').first().json;
const foraDoTeste = cfg.TEST_MODE === true && Telefone !== String(cfg.TEST_NUMBER).replace(/\D/g, '');
return [{ json: {
  Nome: d.pushName || '',
  Telefone,                                   // só dígitos (ex.: 15085551234) — usado no WhatsApp e no Redis
  TelefoneSheet: /^\d+$/.test(Telefone) ? '+' + Telefone : Telefone, // como está na planilha (+15085551234)
  tipoMensagem: tipo,
  fromMe,
  peloCelular: fromMe && /android|ios|web|desktop/i.test(origemApp), // Rodrigo respondeu na mão → pausa o bot
  Mensagem: String(texto).trim(),
  msgId: String(k.id || ''),
  ehAudio,
  foraDoTeste,
  ignorar: grupo || foraDoTeste || !/^\d{8,15}$/.test(Telefone) || (evento !== '' && !/messages[._-]?upsert/i.test(evento))
    || (!fromMe && !ehAudio && !String(texto).trim()),
} }];
