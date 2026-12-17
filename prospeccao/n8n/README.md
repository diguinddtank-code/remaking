# SDR no n8n — arquitetura

Mesmo padrão da Covered Bridge/BISA: n8n self-hosted + Evolution API + Google Sheets + Redis + GPT-4.1 mini.
Os JSONs dos workflows vão ficar nesta pasta (prontos pra colar no n8n) — **sem credenciais nem telefones**.

## Peças

- Evolution: instância **remaking** (número dedicado) · webhook `remakingt` já configurado
- Credencial n8n da Evolution: **Remaking**
- Google Sheets: planilha **"REMAKING — LEADS"**, aba `leads` (colunas em [../pipeline/schema.md](../pipeline/schema.md))
- Redis Chat Memory: chave `rmk_<telefone>`, janela 10
- Nó **Config** em todos os workflows: `TEST_MODE`, `TEST_NUMBER`, `TEST_LIMIT`, `DAILY_LIMIT`, `HORARIO_INICIO=10`, `HORARIO_FIM=17`

## WF1 — Disparo (Seg–Sex, a cada 15 min entre 10h e 17h America/New_York)

```
Cron → Config → Get Leads (ETAPA=qualificado, WhatsApp=SIM, OptOut vazio)
  → Conta enviados hoje (< DAILY_LIMIT?) → pega 1 lead
  → IA gera abertura (modelos de ../copy/abordagem.md + dados do lead)
  → Modo teste? → Evolution sendText
      ├ ok   → ETAPA=abordado, Tentativas=1, UltimoContato=agora, ProximoFollowUp=+2d
      │        → grava msg no Redis (rmk_<tel>, type ai) → Espera 3–8 min
      └ erro → conta erro → 3 seguidos = para tudo e me avisa
```

## WF2 — Agente SDR (webhook messages.upsert da Evolution)

```
Webhook → ignora grupos/fromMe → lookup lead pelo telefone (não achou = cria com Origem=inbound)
  → é opt-out? → responde 1x, ETAPA=perdido, OptOut=SIM, fim
  → ETAPA abordado/followup → vira respondeu
  → AI Agent (System Message em Expression, $now no fim pra cache)
       tools: Atualizar Lead (ETAPA/Observacoes), Avisar Rodrigo
  → Evolution sendText (quebra em 1–2 msgs, delay de digitação)
```

Objetivo do agente: descobrir se quer a **prévia grátis**. Aceitou → coleta logo/fotos/serviços, ETAPA=interessado e manda pro meu WhatsApp: empresa, telefone, resumo da conversa.
Proibido: inventar prazo/preço diferente de US$ 400, prometer ligação, mandar link antes do lead pedir.

## WF3 — Follow-up (Seg–Sex 11h e 15h NY)

```
Get Leads (ETAPA in abordado/followup, ProximoFollowUp <= hoje, OptOut vazio)
  → Tentativas=1 → FU1, Tentativas=2, ETAPA=followup, ProximoFollowUp=+3d
  → Tentativas=2 → FU2 (último), Tentativas=3, ProximoFollowUp=+5d
  → Tentativas=3 e venceu → ETAPA=perdido (sem mensagem)
```

## WF4 — Relatório (todo dia 18h Brasília)

Conta por ETAPA + enviados hoje + respostas hoje → manda resumo no meu WhatsApp.

## WF5 (Fase 6) — API do pipeline

Webhook que o pipeline (`/pipeline`) usa pra ler/gravar na planilha:

- `GET  {url}?action=list` → `[{ID, Empresa, ..., ETAPA}]`
- `POST {url}` body `{action:"update", lead:{ID, ...campos}}` → `{ok:true}`

Proteger com header `x-api-key`.
