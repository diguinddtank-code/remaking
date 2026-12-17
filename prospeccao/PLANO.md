# Remaking SDR — Plano passo a passo

> Projeto paralelo, roda no automático: um SDR de IA que aborda prestadores de serviço nos EUA (contractors, paving, remodeling… e brasileiros/latinos quando aparecerem), qualifica e me entrega o lead quente.
> **Oferta:** site de alta conversão por **US$ 400, pagamento único**.
> Atualizado em 17/12/2026.

---

## A ideia em uma linha

Lista mestre com Score → checa quem tem WhatsApp → **tem WhatsApp: SDR no WhatsApp · não tem: SDR por email** → IA responde no idioma do lead (EN/ES/PT) → follow-up automático → lead quente cai no meu WhatsApp → eu fecho os US$ 400.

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

## Fase 1 — Listas ✅ (17/12)

- [x] Varredura do PC + Drive. Não existe lista de brasileiros; existem 3 scrapes Outscraper de contractors (abr/2026) + 2 planilhas derivadas.
- [x] [`scripts/consolidar.py`](scripts/consolidar.py) junta tudo → `data/leads-master.csv` (fora do git):
  **2.220 empresas únicas**, telefone limpo, sem duplicado (telefone, domínio ou nome+estado), sem empresas fechadas, redes/franquias ou não-prestadores.
- [x] **Score 0–100 (chance de fechar):** sem site próprio +40 · site fraco/builder +20 · 5–150 reviews (pequeno e ativo) +15 · email +5 · nome BR/latino +10/+5 · nicho fora do foco −15 · empresa grande −15.
  Resultado: **469 com Score ≥70** · 1.145 entre 50–69 · 407 sem site próprio · 1.730 com email.
- [x] Colunas extras pro SDR personalizar: `Email`, `Score`, `Motivo`, `Rating`, `Reviews`, `Fuso`, `Idioma`.
- [ ] Rodar `node scripts/evolution.mjs checar data/leads-master.csv` (precisa da API key no `.env`) → coluna `WhatsApp` SIM/NAO.
- [ ] Subir na planilha **REMAKING — LEADS** (Google Sheets da credencial do n8n) e importar no pipeline.
- [ ] Depois: scrape novo focado em brasileiros (Outscraper: "brazilian" + nicho em MA, FL, NJ, GA, CT).

### Estratégia de canais (minha recomendação)

| Grupo | Canal | Por quê |
|---|---|---|
| Tem WhatsApp (checado na Evolution) | **WhatsApp** — SDR com IA | Quem usa WhatsApp no negócio nos EUA costuma ser dono imigrante (latino/BR): responde mais e decide sozinho. |
| Não tem WhatsApp (fixo / americano) | **Email** — sequência de 3 emails | Americano não usa WhatsApp; mensagem fria lá vira denúncia e derruba o número. 1.730 leads têm email. |
| Respondeu em qualquer canal | Conversa continua no mesmo canal; lead quente → me avisa | |

Ordem de disparo: Score ≥70 primeiro, dentro do horário comercial do **fuso do lead** (coluna `Fuso`), 10h–17h.
Copy em inglês/espanhol: [copy/abordagem-en.md](copy/abordagem-en.md) · português: [copy/abordagem.md](copy/abordagem.md).

## Fase 2 — Oferta e copy

1. **Preço:** o remakingagency.com mostra US$ 997. O SDR oferece US$ 400 como condição especial de quem pede a prévia pela conversa (âncora de preço). Alinhar isso no site ou numa página `/oferta`.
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

✅ **Montado (17/12)** num workflow só — `Remaking · SDR (WhatsApp + Email)`, SDR "Luna". Detalhes e passo a passo pra ligar em [n8n/README.md](n8n/README.md).

1. **Disparo + follow-up** — a cada 10 min, 1 WhatsApp por vez, 10h–17h no fuso do lead, Score ≥ 70, D+2 e D+5, depois `perdido`.
2. **Agente (Luna)** — webhook `remakingt`, responde com IA em EN/ES/PT, oferece a prévia grátis, coleta logo/fotos/serviços, move etapa, me avisa quando esquentar.
3. **Email** — mesmo ciclo pra quem não tem WhatsApp. Desligado até criar a credencial de email da Remaking.
4. **Relatório** — seg–sex 17h NY no meu WhatsApp.

Leads na planilha **REMAKING — LEADS** (2.220). Começa em `TEST_MODE` (tudo vai pro meu número).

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
