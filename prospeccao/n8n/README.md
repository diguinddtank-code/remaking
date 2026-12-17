# SDR no n8n — "Luna" (1 workflow só)

**Workflow:** `Remaking · SDR (WhatsApp + Email)` — já criado no n8n, **desligado**, em modo teste.
Mesmo padrão da Covered Bridge/BISA: n8n self-hosted + Evolution API + Google Sheets + Redis + GPT-4.1 mini.

## Arquivos

| Arquivo | O que é |
|---|---|
| `build.cjs` | Gera o workflow a partir de `src/`. `node prospeccao/n8n/build.cjs` |
| `sobe.cjs` | Rebuild + sobe por cima do workflow no n8n, mantendo a credencial que você escolheu. `node prospeccao/n8n/sobe.cjs` |
| `remaking-sdr.json` | Versão pública pra colar no n8n (sem telefone/ID de planilha — preencha o nó **Config**) |
| `src/luna-prompt.txt` | Prompt da Luna (persona, oferta, objeções, etiquetas de etapa) |
| `src/seleciona.js` | Quem recebe mensagem agora + textos de abertura/follow-up/email (EN/ES/PT) |
| `src/prepara.js` · `src/pos-ia.js` | Contexto do lead pra IA · lê as etiquetas e atualiza a planilha |
| `config.local.json` | **gitignored** — seu número, ID da planilha, ID do workflow, credenciais |

Planilha: **REMAKING — LEADS** (aba `leads`, conta Google "Rodrigo Sistema"), colunas em [../pipeline/schema.md](../pipeline/schema.md) + `Canal`.

## Os 3 caminhos

```
WhatsApp (webhook remakingt) ─┐
A cada 10 min (seg–sex)  ─────┼─ Rota → Config → Qual rota?
Teste manual ─────────────────┤
Relatório 17h NY ─────────────┘
```

**1 · Entrada (lead respondeu)**
ignora grupo/status → se fui eu respondendo pelo celular, a Luna **pausa 12h** naquele lead → áudio vira texto (Whisper) →
junta mensagens picadas (12s) → acha o lead na planilha → opt-out curto ("stop", "not interested"…) responde 1x e marca `perdido`+`OptOut` sem gastar IA →
**Luna** (GPT-4.1 mini + memória Redis `rmk_<telefone>`, 12 msgs) → tira as etiquetas `[[ETAPA:x]] [[NOTA:y]]` → responde em até 3 mensagens com "digitando" →
atualiza a planilha (etapa só avança) → me avisa no WhatsApp quando vira **interessado** ou pede humano. IA travou = me avisa pra responder na mão.

**2 · Ciclo (a cada 10 min)**
no máximo **1 WhatsApp por rodada**, seg–sex 10h–17h **no fuso de cada lead**, Score ≥ 70, limite 25/dia:
follow-up vencido primeiro (D+2, depois D+5), senão abertura pro melhor Score →
espera aleatória (até 4 min) → envia → +1 no contador → grava a mensagem na memória da Luna → planilha (`abordado`/`followup`, Tentativas, ProximoFollowUp).
3 mensagens sem resposta = `perdido`. Número **sem WhatsApp** → `WhatsApp=NAO`, `Canal=email` (vai pra fila de email). 3 erros seguidos = pausa 6h e me avisa.

**Email** (mesmo ciclo, 1 por rodada): **desligado** — não existe credencial de email da Remaking no n8n.
Pra ligar: criar credencial Gmail (ex.: contato@remakingagency.com), selecionar nos nós "Envia email" e "Marca email enviado", ativar os 5 nós de email e `EMAIL_ON=true`.

**3 · Relatório** — seg–sex 17h NY no meu WhatsApp: enviados, conversas, funil e lista de quentes.

## Modo teste (padrão)

`TEST_MODE=true`: toda mensagem vai pro **meu número** com `[TESTE → Empresa · tipo]`, sorteando um dos 40 melhores leads; **nada é gravado na planilha**.
Respondendo do meu número, a Luna conversa como se eu fosse aquele lead (contexto em Redis `rmk_teste_ctx`, memória zerada a cada teste).
**Teste manual** ignora horário e limite. Fora do manual: 3 testes por dia.

## Pra ligar

1. Abrir o workflow → nó **Envia WhatsApp** → credencial **Remaking** → salvar.
2. `node prospeccao/n8n/sobe.cjs` (espalha a credencial pros outros 3 nós da Evolution; recusa se não for "Remaking").
3. Conferir na Evolution: instância `remaking` conectada, webhook → `https://webhook.infra-remakingautomacoes.cloud/webhook/remakingt` com `MESSAGES_UPSERT`.
4. Ativar → **Teste manual** algumas vezes → responder do meu celular → olhar o tom.
5. Tudo certo: `TEST_MODE=false`. Começar com `DAILY_LIMIT=15` por 1 semana (chip novo), depois 25–40.

## API do pipeline (Fase 6, ainda não feito)

- `GET  {url}?action=list` → `[{ID, Empresa, ..., ETAPA}]`
- `POST {url}` body `{action:"update", lead:{ID, ...campos}}` → `{ok:true}` · header `x-api-key`
