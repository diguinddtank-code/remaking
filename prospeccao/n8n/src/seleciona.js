// Remaking SDR → nó "Seleciona". Roda a cada 10 min (8h–00h Brasília, todo dia). Manda NO MÁXIMO 1 WhatsApp
// por rodada, só quando são HORA_INICIO–HORA_FIM no fuso do lead, e monta a mensagem a partir dos modelos.
// Saída: { acao: 'whatsapp', opcoes: [até 10 candidatos em ordem] } — o nó "Checa WhatsApp" testa os números
// e o "Escolhido" manda pro primeiro que tem WhatsApp (os sem WhatsApp são marcados NAO e saem da fila).
// + itens { acao: 'encerrar' }. Nada pra fazer → [].
const cfg = $('Config').first().json;
const pausaGeral = !!$('Lê pausa geral').first().json.pausa;
const enviados = Number($('Conta envios').first().json.enviados || 0);
const rows = $input.all().map(i => i.json).filter(r => r && r.Telefone);
const agoraNY = DateTime.now().setZone('America/New_York');
const LIMITE = cfg.TEST_MODE ? Number(cfg.TEST_LIMIT) : Number(cfg.DAILY_LIMIT);
const manual = cfg.manual === true;          // "Teste manual" no modo teste: ignora horário e limite
if (!(manual && cfg.TEST_MODE) && (pausaGeral || enviados >= LIMITE)) return [];

const num = v => Number(String(v ?? '').replace(',', '.')) || 0;
const noHorario = r => {
  const t = agoraNY.setZone(r.Fuso || 'America/New_York');
  if (!t.isValid) return false;
  if (manual && cfg.TEST_MODE) return true;
  return t.hour >= Number(cfg.HORA_INICIO) && t.hour < Number(cfg.HORA_FIM);
};
const hojeDo = r => agoraNY.setZone(r.Fuso || 'America/New_York').toISODate();
const vence = r => !r.ProximoFollowUp || String(r.ProximoFollowUp).slice(0, 10) <= hojeDo(r);
const ativo = r => String(r.OptOut || '').toUpperCase() !== 'SIM';
const etapa = r => String(r.ETAPA || 'base').toLowerCase();

/* ---------------- modelos (copy/abordagem-en.md) ---------------- */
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
const pick = a => a[Math.floor(Math.random() * a.length)];
const NICHE = {
  en: { paving: 'paving', remodeling: 'remodeling', countertops: 'countertop', roofing: 'roofing', landscaping: 'landscaping', masonry: 'masonry', excavation: 'excavation', exterior: 'home exterior', flooring: 'flooring', painting: 'painting', cleaning: 'cleaning', trades: 'home service', outro: 'local service' },
  es: { paving: 'pavimentación', remodeling: 'remodelación', countertops: 'countertops', roofing: 'techos', landscaping: 'jardinería', masonry: 'albañilería', excavation: 'excavación', exterior: 'exteriores', flooring: 'pisos', painting: 'pintura', cleaning: 'limpieza', trades: 'servicios', outro: 'servicios' },
  pt: { paving: 'pavimentação', remodeling: 'reforma', countertops: 'bancadas', roofing: 'telhados', landscaping: 'paisagismo', masonry: 'alvenaria', excavation: 'escavação', exterior: 'área externa', flooring: 'pisos', painting: 'pintura', cleaning: 'limpeza', trades: 'serviços', outro: 'serviços' },
};
function texto(r, tipo) {
  const lang = ['en', 'es', 'pt'].includes(r.Idioma) ? r.Idioma : 'en';
  const first = primeiroNome(r);
  const company = String(r.Empresa || '').replace(/\s*,?\s*(llc|inc|corp|co)\.?$/i, '').trim();
  const niche = NICHE[lang][r.Nicho] || NICHE[lang].outro;
  const rev = num(r.Reviews), rat = num(r.Rating);
  const semSite = String(r.NotaSite) === '0' || !r.Site;
  const me = cfg.SDR_NOME;
  const ola = { en: first ? `Hi ${first}` : 'Hi there', es: first ? `Hola ${first}` : 'Hola', pt: first ? `Oi ${first}` : 'Oi, tudo bem' }[lang];
  const prova = rev >= 3 ? { en: `${rev} reviews${rat ? ` and a ${rat}★ rating` : ''}`, es: `${rev} reseñas${rat ? ` y ${rat}★` : ''}`, pt: `${rev} avaliações${rat ? ` e nota ${rat}★` : ''}` }[lang] : '';

  if (tipo === 'abertura') {
    if (lang === 'es') return semSite
      ? `${ola}, soy ${me} de Remaking Agency. Vi ${company} en Google${prova ? ` — ${prova}` : ''}, pero sin página web propia.\n\nHacemos sitios rápidos para empresas de ${niche} que convierten búsquedas de Google en llamadas. ¿Te preparo una vista previa gratis de cómo quedaría la tuya? Sin costo y sin compromiso.`
      : `${ola}, soy ${me} de Remaking Agency. Revisé la página de ${company} y con algunos cambios podría traerte bastantes más cotizaciones desde el celular.\n\n¿Te preparo una vista previa gratis para que veas la diferencia?`;
    if (lang === 'pt') return semSite
      ? `${ola}! Aqui é o ${me}, da Remaking Agency. Vi a ${company} no Google${prova ? ` — ${prova}` : ''}, mas sem site próprio.\n\nA gente faz sites rápidos pra empresas de ${niche} que transformam busca no Google em ligação. Posso montar uma prévia grátis de como ficaria o de vocês? Sem custo e sem compromisso.`
      : `${ola}! Aqui é o ${me}, da Remaking Agency. Dei uma olhada no site da ${company} e umas mudanças podem trazer bem mais pedidos de orçamento pelo celular.\n\nPosso montar uma prévia grátis pra você ver a diferença?`;
    return semSite
      ? pick([
          `${ola}, ${me} here from Remaking Agency. Came across ${company} on Google${prova ? ` — ${prova}` : ''}, but no website of your own.\n\nWe build fast websites for ${niche} companies that turn those Google searches into calls. Want me to put together a free preview of what yours could look like? No cost, no strings.`,
          `${ola}! This is ${me} with Remaking Agency. Found ${company} on Google Maps${prova ? ` (${prova} — nice!)` : ''} but couldn't find a website for you.\n\nWe make mobile-first sites for ${niche} businesses, built to get more calls and quote requests. Can I mock up a free preview for you? Zero cost to look.`,
        ])
      : pick([
          `${ola}, ${me} from Remaking Agency. Took a quick look at ${company}'s website — a few changes could bring you noticeably more quote requests from phones.\n\nMind if I mock up a free preview so you can see the difference?`,
          `${ola}! ${me} here, Remaking Agency. I checked out ${company}'s site and spotted some quick wins to turn more visitors into calls.\n\nWant a free preview of a refreshed version? No strings attached.`,
        ]);
  }
  if (tipo === 'fu1') return {
    en: pick([`Hey ${first || 'there'}, just making sure this didn't get buried 🙂 The preview takes about 48h and it's on us.`, `${first ? first + ', ' : ''}quick follow-up — still happy to put together that free website preview for ${company}. Want it?`]),
    es: `${first ? first + ', ' : ''}¿alcanzaste a ver mi mensaje? La vista previa está lista en 48h y no te cuesta nada 🙂`,
    pt: `${first ? first + ', ' : ''}conseguiu ver minha mensagem? A prévia fica pronta em 48h e não custa nada 🙂`,
  }[lang];
  return {
    en: `Last one so I don't bother you: if you ever want a new site for ${company}, just reply here. All the best!`,
    es: `Último mensaje para no molestarte: si algún día quieres una página nueva para ${company}, solo responde aquí. ¡Éxitos!`,
    pt: `Última mensagem pra não incomodar: se um dia quiser um site novo pra ${company}, é só responder aqui. Sucesso!`,
  }[lang];
}

const proximo = (r, dias) => agoraNY.setZone(r.Fuso || 'America/New_York').plus({ days: dias }).toISODate();
const saida = [];

/* ---------------- 1) encerra quem já recebeu 3 mensagens sem resposta ---------------- */
if (!cfg.TEST_MODE) {
  rows.filter(r => ['abordado', 'followup'].includes(etapa(r)) && num(r.Tentativas) >= 3 && vence(r))
    .slice(0, 25)
    .forEach(r => saida.push({ json: { acao: 'encerrar', linha: { Telefone: r.Telefone, ETAPA: 'perdido', ProximoFollowUp: '' } } }));
}

/* ---------------- 2) WhatsApp: follow-up vencido primeiro, depois lead novo ---------------- */
const podeWa = r => ativo(r) && String(r.WhatsApp).toUpperCase() !== 'NAO' && noHorario(r);
const fu = rows.filter(r => podeWa(r) && ['abordado', 'followup'].includes(etapa(r)) && [1, 2].includes(num(r.Tentativas)) && vence(r))
  .sort((a, b) => num(b.Score) - num(a.Score))[0];
const fila = rows.filter(r => podeWa(r) && ['base', 'qualificado'].includes(etapa(r)) && num(r.Score) >= Number(cfg.SCORE_MIN))
  .sort((a, b) => num(b.Score) - num(a.Score));
// modo teste não grava nada na planilha → embaralha os 40 melhores pra cada teste ser um lead diferente
const embaralha = a => a.map(x => [Math.random(), x]).sort((p, q) => p[0] - q[0]).map(x => x[1]);
const candidatos = fu ? [fu] : (cfg.TEST_MODE ? embaralha(fila.slice(0, 40)) : fila).slice(0, 10);
// sem travessão (— –) nas mensagens: troca por vírgula
const semTravessao = t => String(t).replace(/\s*[—–]\s*/g, ', ').replace(/, ([!?.])/g, '$1');
function monta(alvo) {
  const tent = num(alvo.Tentativas);
  const tipo = fu ? (tent === 1 ? 'fu1' : 'fu2') : 'abertura';
  const t = semTravessao(texto(alvo, tipo));
  const digitos = String(alvo.Telefone).replace(/\D/g, '');
  return {
    tipo, digitos,
    para: cfg.TEST_MODE ? String(cfg.TEST_NUMBER).replace(/\D/g, '') : digitos,
    texto: cfg.TEST_MODE ? `[TESTE → ${alvo.Empresa} · ${tipo}]\n\n${t}` : t,
    textoMemoria: t,
    esperaSeg: manual ? 0 : Math.floor(Math.random() * Number(cfg.ESPERA_MAX_SEG)),
    digitandoMs: Math.min(5000, 1200 + t.length * 20),
    contextoTeste: JSON.stringify(alvo),
    linha: {
      Telefone: alvo.Telefone,
      ETAPA: tipo === 'abertura' ? 'abordado' : 'followup',
      Tentativas: String(tent + 1),
      UltimoContato: agoraNY.toFormat("yyyy-MM-dd'T'HH:mm"),
      ProximoFollowUp: proximo(alvo, tipo === 'abertura' ? 2 : tipo === 'fu1' ? 3 : 5),
      Canal: 'whatsapp',
      WhatsApp: 'SIM',
    },
    semWhatsApp: { Telefone: alvo.Telefone, WhatsApp: 'NAO' },
  };
}
if (candidatos.length) saida.push({ json: { acao: 'whatsapp', opcoes: candidatos.map(monta) } });

return saida;
