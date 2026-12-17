# SDR no n8n (1 workflow só, persona "Rodrigo")

**Workflow:** `Remaking · SDR (WhatsApp)`, **no ar desde 17/12** (TEST_MODE=false, 15/dia).
Mesmo padrão da Covered Bridge/BISA: n8n self-hosted + Evolution API + Google Sheets + Redis + GPT-4.1 mini.

## Arquivos

| Arquivo | O que é |
|---|---|
| `build.cjs` | Gera o workflow a partir de `src/`. `node prospeccao/n8n/build.cjs` |
| `sobe.cjs` | Rebuild + sobe por cima do workflow no n8n, mantendo a credencial que você escolheu. `node prospeccao/n8n/sobe.cjs` |
| `remaking-sdr.json` | Versão pública pra colar no n8n (sem telefone/ID de planilha — preencha o nó **Config**) |
| `src/luna-prompt.txt` | Prompt do vendedor (persona Rodrigo, oferta, objeções, etiquetas de etapa) |
| `src/escolhido.js` | Checa 10 números de uma vez e escolhe o 1º com WhatsApp |
| `src/seleciona.js` | Quem recebe mensagem agora + textos de abertura/follow-up (EN/ES/PT) |
| `src/prepara.js` · `src/pos-ia.js` | Contexto do lead pra IA · lê as etiquetas e atualiza a planilha |
| `config.local.json` | **gitignored** — seu número, ID da planilha, ID do workflow, credenciais |

Planilha: **REMAKING — LEADS** (aba `leads`, ## Cadência

- **Quando manda:** a cada 10 min, **das 8h às 00h (Brasília), todo dia**, mas só se no fuso do lead forem **8h–20h** (ninguém recebe mensagem de madrugada).
- **Quanto:** no máximo **1 mensagem por rodada** (+ espera aleatória de até 4 min). **Rampa automática** a partir de `RAMPA_INICIO` (17/12): dias 1–3 = 15/dia · dias 4–7 = 25/dia · depois 40/dia (teto `DAILY_LIMIT`).

## Abordagens (rodízio)

30 variantes em `src/seleciona.js` (aberturas EN/ES/PT, follow-up 1 e despedida), sorteadas por lead e só onde fazem sentido (ex.: "reviews" só pra quem tem reviews, "teste no ChatGPT" só pra quem já tem site).
Gatilhos: **busca por IA** (`ia`, `ia-teste`), **reviews desperdiçados** (`reviews`), **pergunta curiosa** (`pergunta`, `9pm`), **risco zero** (`risco-zero`), **comparação** (`comparacao`), **pitch de 30s** (`30s`), follow-ups `sim-nao`, `esqueci`, `facil` e despedida `fecho-ficha`.
Regra: curiosidade com pergunta, nunca afirmação inventada. Sem travessão (o código troca por vírgula).
A abordagem usada fica na coluna **Abordagem** da planilha e o relatório das 23h50 mostra **% de resposta por abordagem**: depois de umas 100 aberturas, corte as piores.
- **Quem:** maior Score primeiro (`SCORE_MIN=70`). Follow-up vencido tem prioridade sobre abertura nova.
- **Sequência por lead:** dia 0 abertura · dia 2 follow-up 1 · dia 5 follow-up 2 · dia 10 vira `perdido` se nunca respondeu.
- **Respostas:** 24h por dia, todo dia (a IA responde em ~15s, juntando mensagens picadas).

## Número sem WhatsApp

Antes de cada abertura o flow checa os **10 próximos números** na Evolution (`check-number`). Quem não tem WhatsApp vira `WhatsApp=NAO` na planilha e **sai da fila pra sempre**; a mensagem vai pro primeiro que tem. Se mesmo assim o envio falhar por "exists:false", marca igual. No 1º teste real, 7 de 10 não tinham WhatsApp.
Se a Evolution cair: não manda nada, conta erro; 3 erros seguidos = pausa 6h e me avisa.

## Quando um lead fica quente

Chega no **meu WhatsApp** (553186669917), enviado pelo número da Remaking:

```
🔥 Remaking SDR · lead QUENTE (topou a prévia)
🏢 Empresa · 📞 telefone · 📍 etapa
📝 notas (serviços, cidades, logo/fotos, horário de ligação…)
💬 última mensagem
👉 link wa.me pra responder
```

Também avisa (🙋) quando o lead pede ligação, parcelamento ou algo que só eu resolvo. Na planilha a etapa vira `interessado`.
**Responda pelo WhatsApp da Remaking** (celular com o chip ou WhatsApp Web): o bot percebe e **pausa 12h** naquele lead.
Todo dia **23h50** chega o resumo: enviados, fila, funil e lista de quentes.

## Os caminhos (técnico)

**Entrada:** ignora grupo/status → se fui eu pelo celular, pausa 12h → áudio vira texto → junta mensagens (12s) → acha o lead → opt-out curto responde 1x e marca `perdido`+`OptOut` → IA (gpt-6-luna + Redis `rmk_<telefone>`) → tira `[[ETAPA]] [[NOTA]]` e travessões → responde em até 3 msgs → planilha → aviso.
**Ciclo:** pausa geral? limite? → lê planilha → seleciona → checa números → envia → conta → memória da IA → planilha.
**Relatório:** 23h50 Brasília.

## Modo teste

`TEST_MODE=true` em `config.local.json` + `node prospeccao/n8n/sobe.cjs`: tudo vai pro meu número com `[TESTE → Empresa]`, nada é gravado (exceto `WhatsApp=NAO` de quem não tem WhatsApp), e a IA só responde o meu número. Disparo na hora: link secreto `TEST_PATH` do `config.local.json`.

. Tudo certo: `TEST_MODE=false`. Começar com `DAILY_LIMIT=15` por 1 semana (chip novo), depois 25–40.

## API do pipeline (no ar)

Rota 4 do workflow. O `remaking.vercel.app/pipeline` lê e grava a mesma planilha do SDR.
- `GET  {url}?action=list` → todos os leads
- `POST {url}` `{action:"update", lead:{ID, ...só os campos alterados}}` → grava (ID novo = linha nova)
- `POST {url}` `{action:"delete", lead:{ID}}` → apaga a linha
- Header `x-api-key` = `PIPELINE_KEY`. URL e chave ficam em `config.local.json` e em `data/pipeline-acesso.txt` (fora do git).
- O app manda só o que mudou, pra não desfazer o que o SDR gravou. Mover pra `perdido`, `proposta` ou `ganho` tira o lead da cadência.
