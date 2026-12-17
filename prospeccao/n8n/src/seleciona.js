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
// Rampa de aquecimento do chip: dias 1–3 = 15/dia, 4–7 = 25/dia, depois 40/dia (nunca passa do DAILY_LIMIT)
const diasNoAr = cfg.RAMPA_INICIO ? Math.floor(DateTime.now().setZone('America/Sao_Paulo').startOf('day').diff(DateTime.fromISO(String(cfg.RAMPA_INICIO), { zone: 'America/Sao_Paulo' }), 'days').days) : 99;
const rampa = diasNoAr < 3 ? 15 : diasNoAr < 7 ? 25 : 40;
const LIMITE = cfg.TEST_MODE ? Number(cfg.TEST_LIMIT) : Math.min(Number(cfg.DAILY_LIMIT), rampa);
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
// Banco de abordagens. Cada variante tem um id (vai pra coluna "Abordagem" da planilha → o relatório mostra
// quantos responderam por abordagem). Regra: gatilho de curiosidade com PERGUNTA, nunca afirmação inventada
// (nada de "olhei seu site" ou "seu concorrente aparece": o lead pode desmentir).
function texto(r, tipo) {
  const lang = ['en', 'es', 'pt'].includes(r.Idioma) ? r.Idioma : 'en';
  const first = primeiroNome(r);
  const company = String(r.Empresa || '').replace(/\s*,?\s*(llc|inc|corp|co)\.?$/i, '').trim();
  const niche = NICHE[lang][r.Nicho] || NICHE[lang].outro;
  const city = String(r.Cidade || '').trim() || { en: 'your area', es: 'tu zona', pt: 'sua região' }[lang];
  const rev = num(r.Reviews), rat = num(r.Rating);
  const semSite = String(r.NotaSite) === '0' || !r.Site;
  const me = cfg.SDR_NOME;
  const aN = w => (/^[aeiou]/i.test(w) ? 'an ' : 'a ') + w;          // a paving / an excavation
  const de = n => /s$/i.test(n) ? n + "'" : n + "'s";                // Emulsions' / Neil Seal's
  const ola = { en: first ? `Hi ${first}` : 'Hi there', es: first ? `Hola ${first}` : 'Hola', pt: first ? `Oi ${first}` : 'Oi, tudo bem' }[lang];
  const hey = { en: first ? `Hey ${first}` : 'Hey', es: first ? `Hola ${first}` : 'Hola', pt: first ? `Fala ${first}` : 'Opa, tudo certo' }[lang];
  const temProva = rev >= 3;
  const prova = temProva ? { en: `${rev} reviews${rat ? ` and a ${rat}★ rating` : ''}`, es: `${rev} reseñas${rat ? ` y ${rat}★` : ''}`, pt: `${rev} avaliações${rat ? ` e nota ${rat}★` : ''}` }[lang] : '';
  const quem = { s: semSite, c: !semSite, p: temProva };
  // w = onde vale: 's' sem site, 'c' com site, 'p' precisa ter reviews; '' = todos
  const usa = list => { const ok = list.filter(v => !v.w || v.w.split('').every(k => quem[k])); const v = pick(ok); return { id: `${lang}-${tipo === 'abertura' ? '' : tipo + '-'}${v.id}`, t: v.t }; };

  if (tipo === 'abertura') {
    if (lang === 'en') return usa([
      // clássicas (as que já rodavam)
      { id: 'classica', w: 's', t: `${ola}, ${me} here from Remaking Agency. Came across ${company} on Google${prova ? `, ${prova}` : ''}, but no website of your own.\n\nI build fast websites for ${niche} companies that turn those Google searches into calls. Want me to put together a free preview of what yours could look like? No cost, no strings.` },
      { id: 'classica-site', w: 'c', t: `${ola}, ${me} from Remaking Agency. Most ${niche} websites lose calls on phones for 2 or 3 simple reasons.\n\nWant me to build a free preview of a new version for ${company} so you can compare side by side? No strings.` },
      // curiosidade: busca por IA
      { id: 'ia', t: `${ola}, quick question for ${company}: if someone in ${city} asks ChatGPT for the best ${niche} company, does your name come up?\n\nI'm ${me}, I build websites made to show up on Google AND on AI search. Want me to make a free preview of yours so you can see it?` },
      { id: 'ia-teste', w: 'c', t: `${hey}! Try this: open ChatGPT and ask "best ${niche} company in ${city}". Is ${company} on the list? 👀\n\nI'm ${me} from Remaking Agency. That's exactly what I build sites for. Want a free preview of a version made for Google and AI search?` },
      // reviews desperdiçados
      { id: 'reviews', w: 'sp', t: `${ola}, ${me} here. ${company} has ${prova} on Google, that's real trust you earned.\n\nBut when people want to learn more there's no website, and a lot of them just call the next company. Can I build you a free preview so those clicks turn into calls?` },
      { id: 'reviews-site', w: 'cp', t: `${ola}! ${prova} on Google, people clearly love ${company}.\n\nQuestion: does your website turn visitors into calls as well as your reviews do? I'm ${me}, I can show you with a free preview. Want it?` },
      // pergunta estranha / curiosidade
      { id: 'pergunta', w: 's', t: `${hey}, random question for ${aN(niche)} pro 😄 Where do people go after they find ${company} on Google?\n\nI'm ${me}, I build websites for contractors, and I'd love to show you a free preview of yours. Interested?` },
      { id: '9pm', t: `${ola}! If a homeowner in ${city} finds ${company} at 9pm on their phone, can they request a quote in 10 seconds?\n\nThat's what I build for ${niche} companies. I'm ${me}, Remaking Agency. Want a free preview of yours?` },
      // risco zero / eu faço antes
      { id: 'risco-zero', t: `${ola}, ${me} from Remaking Agency. I'd like to build a website for ${company} before you pay anything.\n\nIf you like it, we talk. If not, you just ignore it. Want me to put the preview together?` },
      // comparação (sem inventar concorrente)
      { id: 'comparacao', w: 's', t: `${ola}, quick one. People searching for ${niche} in ${city} compare you with companies that have websites.\n\n${company} has what it takes to win that comparison, it just needs a page that sells. I'm ${me}, can I show you a free preview?` },
      // pitch de 30 segundos
      { id: '30s', t: `${ola}! ${me} here, Remaking Agency. 30 second pitch:\n\nI build fast websites for ${niche} companies that show up on Google AND AI search, in English and Spanish. I'll make ${de(company)} preview first, free. Want to see it?` },
    ]);
    if (lang === 'es') return usa([
      { id: 'classica', w: 's', t: `${ola}, soy ${me} de Remaking Agency. Vi ${company} en Google${prova ? `, ${prova}` : ''}, pero sin página web propia.\n\nHago sitios rápidos para empresas de ${niche} que convierten búsquedas de Google en llamadas. ¿Te preparo una vista previa gratis de cómo quedaría la tuya? Sin costo y sin compromiso.` },
      { id: 'classica-site', w: 'c', t: `${ola}, soy ${me} de Remaking Agency. La mayoría de páginas de ${niche} pierden llamadas en el celular por 2 o 3 detalles simples.\n\n¿Te armo una vista previa gratis de una versión nueva para ${company} y comparas?` },
      { id: 'ia', t: `${ola}, una pregunta rápida: si alguien en ${city} le pide a ChatGPT la mejor empresa de ${niche}, ¿aparece ${company}?\n\nSoy ${me}, hago páginas hechas para salir en Google y en las búsquedas con IA. ¿Te preparo una vista previa gratis?` },
      { id: 'risco-zero', t: `${ola}, soy ${me} de Remaking Agency. Quiero hacer la página web de ${company} antes de que pagues nada.\n\nSi te gusta, hablamos. Si no, la ignoras. ¿Te la preparo?` },
      { id: 'reviews', w: 'sp', t: `${ola}! ${company} tiene ${prova} en Google, eso es confianza ganada.\n\nPero cuando la gente quiere saber más no hay página web, y muchos llaman a otra empresa. Soy ${me}, ¿te hago una vista previa gratis?` },
    ]);
    return usa([
      { id: 'classica', w: 's', t: `${ola}! Aqui é o ${me}, da Remaking Agency. Vi a ${company} no Google${prova ? `, ${prova}` : ''}, mas sem site próprio.\n\nEu faço sites rápidos pra empresas de ${niche} que transformam busca no Google em ligação. Posso montar uma prévia grátis de como ficaria o de vocês? Sem custo e sem compromisso.` },
      { id: 'classica-site', w: 'c', t: `${ola}! Aqui é o ${me}, da Remaking Agency. A maioria dos sites de ${niche} perde ligação no celular por 2 ou 3 detalhes simples.\n\nPosso montar uma prévia grátis de uma versão nova da ${company} pra você comparar?` },
      { id: 'ia', t: `${hey}! Pergunta rápida: se alguém em ${city} pedir pro ChatGPT a melhor empresa de ${niche}, a ${company} aparece?\n\nAqui é o ${me}, eu faço site feito pra aparecer no Google e nas buscas por IA. Quer que eu monte uma prévia grátis?` },
      { id: 'risco-zero', t: `${ola}! Aqui é o ${me}, da Remaking Agency. Quero montar o site da ${company} antes de você pagar qualquer coisa.\n\nSe curtir, a gente conversa. Se não, é só ignorar. Posso fazer?` },
      { id: 'reviews', w: 'sp', t: `${hey}! A ${company} tem ${prova} no Google, isso é confiança que vocês conquistaram.\n\nSó que quem quer saber mais não acha site, e muita gente acaba ligando pra outra empresa. Aqui é o ${me}, posso montar uma prévia grátis?` },
    ]);
  }
  if (tipo === 'fu1') {
    if (lang === 'en') return usa([
      { id: 'enterrou', t: `${hey}, did this get buried? 🙂 The preview takes me about 48h and costs you nothing to see.` },
      { id: 'sim-nao', t: `Quick yes or no${first ? ', ' + first : ''}: want the free website preview for ${company}?` },
      { id: 'esqueci', t: `${hey}, one thing I forgot: the preview also shows how ${company} would come up when someone asks an AI for ${aN(niche)} company in ${city}. Still want it? It's free.` },
      { id: 'facil', t: `${hey}! To make it easy: just reply with your 3 main services and I'll build ${de(company)} preview. That's all I need.` },
    ]);
    if (lang === 'es') return usa([
      { id: 'enterrou', t: `${first ? first + ', ' : ''}¿alcanzaste a ver mi mensaje? La vista previa está lista en 48h y no te cuesta nada 🙂` },
      { id: 'sim-nao', t: `Pregunta rápida${first ? ', ' + first : ''}: ¿sí o no a la vista previa gratis de la página de ${company}?` },
    ]);
    return usa([
      { id: 'enterrou', t: `${first ? first + ', ' : ''}conseguiu ver minha mensagem? A prévia fica pronta em 48h e não custa nada 🙂` },
      { id: 'sim-nao', t: `Rapidinho${first ? ', ' + first : ''}: sim ou não pra prévia grátis do site da ${company}?` },
    ]);
  }
  if (lang === 'en') return usa([
    { id: 'tchau', t: `Last one so I don't bother you: if you ever want a new site for ${company}, just reply here. All the best!` },
    { id: 'fecho-ficha', t: `${hey}, should I close ${de(company)} file, or do you still want the free preview? Either answer works 👍` },
  ]);
  if (lang === 'es') return usa([
    { id: 'tchau', t: `Último mensaje para no molestarte: si algún día quieres una página nueva para ${company}, solo responde aquí. ¡Éxitos!` },
    { id: 'fecho-ficha', t: `${hey}, ¿cierro el archivo de ${company} o todavía quieres la vista previa gratis? Cualquier respuesta está bien 👍` },
  ]);
  return usa([
    { id: 'tchau', t: `Última mensagem pra não incomodar: se um dia quiser um site novo pra ${company}, é só responder aqui. Sucesso!` },
    { id: 'fecho-ficha', t: `${hey}, fecho a ficha da ${company} ou ainda quer a prévia grátis? Qualquer resposta tá ótima 👍` },
  ]);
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
  const v = texto(alvo, tipo);
  const t = semTravessao(v.t);
  const digitos = String(alvo.Telefone).replace(/\D/g, '');
  return {
    tipo, digitos,
    para: cfg.TEST_MODE ? String(cfg.TEST_NUMBER).replace(/\D/g, '') : digitos,
    abordagem: v.id,
    texto: cfg.TEST_MODE ? `[TESTE → ${alvo.Empresa} · ${v.id}]\n\n${t}` : t,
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
      ...(tipo === 'abertura' ? { Abordagem: v.id } : {}),
    },
    semWhatsApp: { Telefone: alvo.Telefone, WhatsApp: 'NAO' },
  };
}
if (candidatos.length) saida.push({ json: { acao: 'whatsapp', opcoes: candidatos.map(monta) } });

return saida;
