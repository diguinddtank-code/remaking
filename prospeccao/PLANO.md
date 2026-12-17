# Remaking SDR — Plano passo a passo

> Projeto paralelo, roda no automático: um SDR de IA no WhatsApp que acha empresas brasileiras nos EUA, aborda, qualifica e me entrega o lead quente.
> **Oferta:** site de alta conversão por **US$ 400, pagamento único**.
> Atualizado em 17/12/2026.

---

## A ideia em uma linha

Lista de empresas BR nos EUA → filtra quem tem WhatsApp → SDR (n8n + Evolution + GPT) aborda em português → follow-up automático → lead quente cai no meu WhatsApp → eu fecho os US$ 400.

## Stack (a mesma dos SDRs da Covered Bridge e BISA)

| Peça | Ferramenta |
|---|---|
| Banco de leads | Google Sheets — planilha mestre **"REMAKING — LEADS"** (colunas em [pipeline/schema.md](pipeline/schema.md)) |
| Pipeline visual | **remaking.vercel.app/pipeline** (React + GSAP, código em `pipeline-app/`) |
| Automação | n8n self-hosted (VPS) |
| WhatsApp | Evolution API — instância **remaking** (credencial n8n "Remaking", webhook `remakingt`) (número dedicado, nunca o meu pessoal) |
| Cérebro | AI Agent com GPT-4.1 mini + Redis Chat Memory (chave `rmk_<telefone>`) |

---

## Fase 0 — Fundação ✅ (hoje)

- [x] Pasta do projeto: `Desktop\Trabalhos\remaking\prospeccao`
- [x] Repo no GitHub (`diguinddtank-code/remaking`, branch `sdr-prospeccao`)
- [x] Pipeline (Kanban + visão geral) no ar em `/pipeline` + schema das colunas + modelo de CSV
- [x] Este plano

> ⚠️ O repo é **público**. Lista de lead real vai só em `prospeccao/data/` (ignorada pelo git) ou no Google Sheets. Nunca commitar telefone de lead.

## Fase 1 — Organizar as listas (próximo passo)

1. Varrer PC + Google Drive atrás das listas de empresas que já tenho.
2. Juntar tudo na planilha mestre **"REMAKING — LEADS"** no formato do [schema](pipeline/schema.md).
3. Limpar:
   - telefone em formato E.164 (`+1XXXXXXXXXX`);
   - remover duplicados pelo telefone;
   - marcar `Origem` (de qual lista veio).
4. Filtrar brasileiros: nome da empresa/dono, site/Instagram em português, nicho típico (cleaning, construção, beleza, food, transporte, imobiliária etc.).
5. Validar WhatsApp em lote pela Evolution API (`POST /chat/whatsappNumbers/{instancia}`) → preenche a coluna `WhatsApp` com SIM/NAO.
6. Dar nota pro site atual (0–10). Sem site ou site ruim = prioridade.
7. Quem passou no filtro vai pra etapa **Qualificado**.

**Pronto quando:** planilha mestre com pelo menos 300 leads qualificados com WhatsApp SIM.

## Fase 2 — Oferta e copy

1. Página da oferta em `remakingagency.com/sites` com 3 sites de exemplo, prazo (ex: 7 dias) e "US$ 400 pagamento único".
2. **Gancho principal (minha recomendação):** prévia grátis. O SDR oferece mostrar como ficaria o site da empresa *antes* de cobrar. Quem aceita vira lead quente.
3. Scripts em [copy/abordagem.md](copy/abordagem.md): abertura, 2 follow-ups, respostas às objeções e opt-out.

**Pronto quando:** página no ar + copy aprovada.

## Fase 3 — Infra do WhatsApp

1. Chip/número dedicado só pra prospecção.
2. ~~Instância na Evolution~~ ✅ criada: **remaking**, webhook `remakingt`, credencial n8n **Remaking**.
3. Aquecimento de 7 a 14 dias: conversar normal, foto de perfil com a marca, descrição, catálogo. Sem disparo frio nessa fase.
4. Ter um 2º número de reserva já aquecendo (se o 1º cair, não para tudo).

**Pronto quando:** número aquecido, perfil comercial completo.

## Fase 4 — SDR no n8n

Arquitetura completa em [n8n/README.md](n8n/README.md). São 4 workflows:

1. **Disparo** — Seg–Sex, 10h–17h (horário do lead), pega leads `qualificado`, gera abertura personalizada, envia, marca `abordado`, espera 3–8 min aleatório.
2. **Agente SDR** — webhook da Evolution, responde com IA, qualifica, oferece a prévia grátis, move etapa, me avisa quando esquentar.
3. **Follow-up** — D+2 e D+5 sem resposta; depois disso → `perdido`.
4. **Relatório** — todo dia 18h me manda no WhatsApp: enviados, respostas, quentes, fechados.

Config igual à reativação da CB: `TEST_MODE`, `TEST_NUMBER`, `DAILY_LIMIT`. Começar tudo em modo teste.

**Pronto quando:** fluxo completo testado no meu número em modo teste.

## Fase 5 — Piloto

- Semana 1: 20 envios/dia. Semana 2: 40/dia. Só sobe se não tiver bloqueio nem denúncia.
- Medir no pipeline: taxa de resposta, % que aceita a prévia, fechamentos.
- Ajustar copy a cada 100 envios.

**Metas do piloto (2 semanas, ~400 abordagens):** 15% respondem · 5% pedem a prévia · 2% fecham = **~8 sites = US$ 3.200**.

## Fase 6 — Escala + pipeline conectado

- Dashboard lê e grava direto na planilha via webhook do n8n (engrenagem no pipeline já tem o campo).
- Mais listas (Google Maps por cidade com forte presença BR: MA, FL, NJ, GA, CT, NY, TX).
- Upsell pós-venda: manutenção mensal, Google Business, tráfego pago.

---

## Regras pra não perder o número

- Só número **comercial publicado** da empresa. Nada de lista comprada de pessoa física.
- Abertura curta, personalizada, sem link na 1ª mensagem.
- Opt-out sempre respeitado: "SAIR", "não tenho interesse", "para" → etapa `perdido` + `OptOut=SIM`, nunca mais recebe.
- Máximo 3 mensagens sem resposta (abertura + 2 follow-ups).
- Delays aleatórios, limite diário e parada automática depois de 3 erros seguidos (igual à reativação v4 da CB).

## Etapas do pipeline

`base` → `qualificado` → `abordado` → `followup` → `respondeu` → `interessado` → `proposta` → `ganho` / `perdido`

Definição de cada uma em [pipeline/schema.md](pipeline/schema.md).
