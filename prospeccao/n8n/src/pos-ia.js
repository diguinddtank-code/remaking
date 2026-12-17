// Remaking SDR → nó "Pós IA". Lê as etiquetas que a Luna põe no fim ([[ETAPA:x]] [[NOTA:y]]),
// tira elas do texto, quebra a resposta em até 3 mensagens e prepara a atualização da planilha.
const cfg = $('Config').first().json;
const p = $('Prepara').first().json;
let out = String($input.first().json.output ?? '').replace(/\r/g, '').trim();

const tag = (nome) => { const m = out.match(new RegExp('\\[\\[\\s*' + nome + '\\s*:\\s*([^\\]]*)\\]\\]', 'i')); return m ? m[1].trim() : ''; };
let etapaIA = tag('ETAPA').toLowerCase();
const nota = tag('NOTA');
out = out.replace(/\[\[[^\]]*\]\]/g, '').replace(/\s*[—–]\s*/g, ', ').replace(/, ([!?.])/g, '$1').replace(/\n{3,}/g, '\n\n').trim();

// Só avança no funil (nunca volta), exceto perdido/humano
const RANK = { '': 0, base: 0, qualificado: 1, abordado: 2, followup: 2, respondeu: 3, interessado: 4, proposta: 5, ganho: 6 };
const atual = String(p.etapaAtual || '').toLowerCase();
let etapa = atual || 'respondeu';
if (etapaIA === 'perdido') etapa = 'perdido';
else if (etapaIA === 'humano') etapa = RANK[atual] >= 4 ? atual : 'interessado';
else if (RANK[etapaIA] !== undefined && RANK[etapaIA] > (RANK[atual] ?? 0)) etapa = etapaIA;
if ((RANK[etapa] ?? 0) < 3 && etapa !== 'perdido') etapa = 'respondeu';

const hoje = DateTime.now().setZone('America/New_York').toFormat('MM/dd');
const obs = nota ? `${hoje} ${nota}${p.observacoes ? ' | ' + p.observacoes : ''}`.slice(0, 1500) : p.observacoes;
const ficouQuente = ['interessado', 'proposta'].includes(etapa) && etapa !== atual;
// humano: avisa só quando a Luna anotou algo novo (evita 3 avisos pela mesma ligação)
const avisar = ficouQuente || (etapaIA === 'humano' && !!nota);

// quebra em até 3 mensagens (parágrafos), "digitando" proporcional
let blocos = out ? out.split(/\n[ \t]*\n+/).map(b => b.trim()).filter(Boolean) : [];
while (blocos.length > 3) { const u = blocos.pop(); blocos[blocos.length - 1] += '\n\n' + u; }

const meta = {
  Telefone: p.Telefone,
  TelefoneSheet: p.TelefoneSheet,
  gravar: p.gravar,
  linha: {
    Telefone: p.TelefoneSheet,
    ETAPA: etapa,
    Observacoes: obs || '',
    UltimoContato: DateTime.now().setZone('America/New_York').toFormat("yyyy-MM-dd'T'HH:mm"),
    ProximoFollowUp: '',
    Idioma: p.idioma,
    Canal: 'whatsapp',
    WhatsApp: 'SIM',
    ...(p.leadExiste ? {} : { ID: 'rmk-in-' + p.Telefone, Empresa: p.empresa || p.Nome || '(inbound)', Origem: 'inbound', Criado: DateTime.now().toISODate(), Valor: String(cfg.PRECO), Tentativas: '0' }),
    ...(etapa === 'perdido' && etapaIA === 'perdido' ? { OptOut: 'SIM' } : {}),
  },
  avisar,
  avisoTexto: avisar ? [
    etapaIA === 'humano' ? '🙋 *Remaking SDR · lead quer falar com você*' : '🔥 *Remaking SDR · lead QUENTE (topou a prévia)*',
    `🏢 ${p.empresa || p.Nome || '(sem nome)'}${p.ehTeste ? ' [TESTE]' : ''}`,
    `📞 +${p.Telefone}`,
    `📍 Etapa: ${etapa}`,
    obs ? `📝 ${String(obs).slice(0, 600)}` : '',
    `💬 Última msg: "${String(p.mensagem).slice(0, 300)}"`,
    '',
    `👉 Responda pelo WhatsApp da *Remaking* (o bot pausa 12h nesse lead quando você responde): https://wa.me/${p.Telefone}`,
  ].filter(x => x !== '').join('\n').replace('\n👉', '\n\n👉') : '',
};
if (!blocos.length) return [{ json: { ...meta, texto: '', semTexto: true } }];
return blocos.map((t, i) => ({ json: { ...meta, texto: t, parte: i + 1, digitandoMs: Math.min(5000, 900 + t.length * 25) } }));
