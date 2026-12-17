// Remaking SDR → nó "Escolhido". Recebe a checagem da Evolution ("esses números têm WhatsApp?")
// e escolhe o 1º candidato que TEM. Quem não tem vai em semWa (marcado WhatsApp=NAO na planilha e sai da fila).
// Se a checagem falhar (Evolution fora), não arrisca: não manda nada nessa rodada e conta como erro.
const sel = $('Seleciona').all().map(i => i.json).find(j => j.acao === 'whatsapp');
const r = $input.first().json;
const lista = r && r.success !== false && Array.isArray(r.data) ? r.data : (Array.isArray(r) ? r : null);
const existe = {};
if (lista) for (const x of lista) {
  const d = String(x.number || x.jid || '').replace(/@.*/, '').replace(/\D/g, '');
  if (d) existe[d] = x.exists === true;
}
const semWa = [];
let escolhido = null;
if (lista) {
  for (const o of sel.opcoes) {
    const e = existe[o.digitos];
    if (e === false) { semWa.push(o.semWhatsApp); continue; }
    if (e === true && !escolhido) escolhido = o;
  }
}
return [{ json: {
  ...(escolhido || {}),
  temEscolhido: !!escolhido,
  semWa,
  checagemOk: !!lista,
  erroChecagem: lista ? '' : JSON.stringify(r).slice(0, 300),
} }];
