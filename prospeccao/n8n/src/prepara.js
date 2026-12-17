// Remaking SDR → nó "Prepara". Junta as mensagens picadas, acha o lead na planilha,
// detecta idioma e opt-out e monta o contexto que a Luna (IA) recebe.
const cfg = $('Config').first().json;
const msg = $('Lê mensagem').first().json;
const buf = $('Lê buffer').first().json.buffer;
const partes = Array.isArray(buf) ? buf : (buf ? [buf] : []);
// Redis guarda do mais antigo pro mais novo (push no fim)
const mensagem = (partes.length ? partes : [$('Lê buffer').first().json.texto || msg.Mensagem]).map(String).join('\n').trim();

const linhas = $('Busca lead').all().map(i => i.json).filter(r => r && r.Telefone);
let lead = linhas[0] || null;

// Modo teste: quem responde é o meu número → usa o contexto do último lead de teste
const ehTeste = String(msg.Telefone) === String(cfg.TEST_NUMBER).replace(/\D/g, '');
let ctxTeste = null;
try { ctxTeste = JSON.parse($('Lê contexto teste').first().json.ctx || 'null'); } catch (e) { ctxTeste = null; }
if (ehTeste && cfg.TEST_MODE && ctxTeste) lead = ctxTeste;

function idiomaDe(txt) {
  const t = ' ' + String(txt ?? '').toLowerCase().replace(/[^a-zà-ÿ0-9ç\s]/g, ' ').replace(/\s+/g, ' ') + ' ';
  const conta = l => l.reduce((n, w) => n + (t.includes(' ' + w + ' ') ? 1 : 0), 0);
  const pt = conta(['oi', 'olá', 'ola', 'você', 'voce', 'quanto', 'custa', 'obrigado', 'obrigada', 'não', 'nao', 'gostaria', 'bom', 'boa', 'tudo', 'muito', 'também', 'tambem', 'então', 'entao', 'qual', 'quero', 'pode', 'tô', 'tá', 'né', 'site', 'empresa', 'sim', 'serviços', 'servicos', 'trabalhamos', 'ligação', 'ligacao', 'amanhã', 'amanha', 'beleza', 'valeu', 'blz', 'vocês', 'voces', 'agora', 'mais', 'mas', 'eu', 'pra', 'com']) + (/[ãõ]|ção|ções/.test(t) ? 2 : 0);
  const en = conta(['hi', 'hello', 'hey', 'the', 'is', 'are', 'how', 'much', 'my', 'thanks', 'thank', 'you', 'please', 'what', 'when', 'where', 'can', 'i', 'want', 'yes', 'yeah', 'sure', 'ok', 'website', 'price', 'cost', 'who', 'this', 'interested', 'not', 'no', 'to', 'it', 'now', 'ready', 'got', 'send', 'just', 'do', 'we', 'our', 'for', 'and', 'that', 'if', 'so', 'cool', 'sounds', 'good', 'need', 'call', 'me', 'your', 'have', 'get', 'u', 'ya', 'thx', 'lmk', 'yep', 'nope', 'nah', 'great', 'later']);
  const es = conta(['hola', 'quiero', 'cuánto', 'cuanto', 'cuesta', 'gracias', 'sí', 'si', 'para', 'por', 'favor', 'buenas', 'buenos', 'tiene', 'información', 'informacion', 'dónde', 'donde', 'el', 'la', 'es', 'está', 'esta', 'qué', 'que', 'página', 'pagina', 'precio', 'y', 'de', 'en', 'los', 'las', 'son', 'con', 'muy', 'claro', 'perfecto', 'bueno', 'vale', 'tengo', 'necesito', 'quisiera', 'servicios', 'trabajamos', 'mándame', 'mandame', 'pago', 'mes', 'ya', 'pero', 'cómo', 'como', 'también', 'tambien', 'usted', 'ustedes']);
  const max = Math.max(pt, en, es);
  if (max < 2) return '';
  if (pt === max && pt > es) return 'pt';
  if (en === max && en > es) return 'en';
  return 'es';
}
const detectado = idiomaDe(mensagem);
const idioma = detectado || (lead && lead.Idioma) || 'en';
const NOMES = { en: 'ENGLISH', es: 'SPANISH (español)', pt: 'BRAZILIAN PORTUGUESE' };

// Opt-out claro e curto: responde 1 vez e nunca mais manda nada (não gasta IA)
const OPTOUT = /^(stop|unsubscribe|remove( me)?|not interested|no thanks|no thank you|don'?t (text|message|contact) me|wrong number|para|pare|sair|não tenho interesse|nao tenho interesse|não quero|nao quero|no me interesa|no gracias|no estoy interesad[oa])[\s.!]*$/i;
const optout = mensagem.length <= 60 && OPTOUT.test(mensagem.trim());

// Primeiro nome só se "Contato" parecer pessoa (1–2 palavras, sem cara de empresa e diferente do nome da empresa)
function primeiroNome(r) {
  const c = String(r.Contato || '').trim();
  const emp = String(r.Empresa || '').toLowerCase();
  if (!c || c.split(/\s+/).length > 2) return '';
  if (/\b(llc|inc|co|corp|company|construction|paving|asphalt|services?|roofing|landscap\w*|contract\w*|group|sons|and|&|solutions|builders?|concrete|remodel\w*|cleaning|painting|enterprises?|sealcoat\w*|surfaces?|works|designs?|homes?|outdoors?|exteriors?|interiors?|stone|granite|marble|floors?|flooring|tile|pavers?|masonry|excavat\w*|electric\w*|plumbing|hvac|heating|cooling|lawn|tree|fenc\w*|decks?|windows?|doors?|kitchens?|baths?|cabinets?|restoration|renovations?|improvements?|maintenance|repairs?|pros?|experts?|masters?|unlimited|usa|america|blacktop|sealing|driveways?)\b/i.test(c)) return '';
  const n = c.split(/\s+/)[0];
  if (!/^[A-Za-zÀ-ÿ-]{2,}$/.test(n) || emp.startsWith(n.toLowerCase())) return '';
  return n.charAt(0).toUpperCase() + n.slice(1).toLowerCase();
}
const L = lead || {};
const contexto = [
  `Company: ${L.Empresa || msg.Nome || 'unknown (lead not in our list — they wrote to us first)'}`,
  primeiroNome(L) ? `Contact first name: ${primeiroNome(L)}` : 'Contact name: unknown (do not guess a name)',
  L.Nicho ? `Niche: ${L.Nicho}` : '',
  (L.Cidade || L.Estado) ? `Location: ${[L.Cidade, L.Estado].filter(Boolean).join(', ')}` : '',
  L.Rating ? `Google: ${L.Rating}★ · ${L.Reviews || 0} reviews` : '',
  L.Site ? `Current website: ${L.Site}` : 'Current website: none of their own',
  L.Motivo ? `Why they are a fit: ${L.Motivo}` : '',
  `Pipeline stage: ${L.ETAPA || 'new inbound'}`,
  L.Observacoes ? `Notes so far: ${String(L.Observacoes).slice(0, 400)}` : '',
].filter(Boolean).join('\n');

return [{ json: {
  Telefone: msg.Telefone,
  TelefoneSheet: lead && lead.Telefone ? lead.Telefone : msg.TelefoneSheet,
  Nome: msg.Nome,
  leadExiste: !!(lead && lead.ID),
  ehTeste,
  gravar: !(cfg.TEST_MODE && ehTeste),
  etapaAtual: (lead && lead.ETAPA) || '',
  observacoes: (lead && lead.Observacoes) || '',
  empresa: L.Empresa || msg.Nome || '',
  idioma,
  idiomaNome: NOMES[idioma],
  optout,
  mensagem,
  contexto,
  agentInput: detectado
    ? `${mensagem}\n\n[system: reply in ${NOMES[idioma]}]`
    : `${mensagem}\n\n[system: reply in the same language the lead is writing in (if unclear: ${NOMES[idioma]})]`,
} }];
