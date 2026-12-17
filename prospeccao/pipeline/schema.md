# Schema — planilha "REMAKING — LEADS"

Mesmas colunas no Google Sheets, no CSV e no pipeline (`index.html`). O n8n lê e grava por esses nomes exatos.

| Coluna | Exemplo | Quem preenche | Observação |
|---|---|---|---|
| ID | `rmk-000123` | import | único, nunca muda |
| Empresa | Silva Cleaning LLC | lista | |
| Contato | Marcos Silva | lista / SDR | nome do dono, se souber |
| Telefone | `+15085551234` | lista | E.164, só números com `+1` |
| WhatsApp | SIM / NAO / ? | validação Evolution | só `SIM` entra no disparo |
| Nicho | cleaning | lista | cleaning, construcao, beleza, food, transporte, imobiliaria, outro |
| Cidade | Framingham | lista | |
| Estado | MA | lista | sigla |
| Site | silvacleaning.com | lista | vazio = não tem site (prioridade) |
| Instagram | @silvacleaning | lista | |
| NotaSite | 3 | eu / IA | 0–10, quanto menor, maior a dor |
| Origem | drive-lista-MA-2025 | import | de qual lista veio |
| ETAPA | qualificado | n8n / eu | ver tabela abaixo |
| Tentativas | 1 | n8n | nº de mensagens enviadas sem resposta |
| UltimoContato | 2026-12-17T14:05 | n8n | ISO, horário de NY |
| ProximoFollowUp | 2026-12-19 | n8n | data do próximo follow-up |
| Valor | 400 | eu | valor fechado (padrão 400) |
| OptOut | SIM / vazio | n8n | SIM = nunca mais mandar nada |
| Observacoes | pediu prévia, quer cor azul | SDR / eu | |
| Criado | 2026-12-17 | import | |
| Email | owner@empresa.com | lista | canal de email pra quem não tem WhatsApp |
| Score | 85 | consolidar.py | 0–100, chance de fechar (ver PLANO.md) |
| Motivo | sem site próprio, 27 reviews | consolidar.py | por que ganhou essa nota — a IA usa na abertura |
| Rating / Reviews | 4.8 / 27 | lista | nota e nº de reviews no Google |
| Fuso | America/New_York | consolidar.py | horário de envio respeita o fuso do lead |
| Idioma | en / es / pt | consolidar.py / SDR | idioma da abordagem |

## Etapas (coluna ETAPA)

| ETAPA | Nome no pipeline | Significa | Quem move |
|---|---|---|---|
| `base` | Base | importado, ainda não filtrado | import |
| `qualificado` | Qualificado | brasileiro + WhatsApp SIM + site fraco/sem site | eu / script |
| `abordado` | Abordado | recebeu a 1ª mensagem | WF Disparo |
| `followup` | Follow-up | recebeu FU1 ou FU2, sem resposta | WF Follow-up |
| `respondeu` | Respondeu | respondeu qualquer coisa | WF Agente |
| `interessado` | Interessado | pediu a prévia / quer saber mais | WF Agente → me avisa |
| `proposta` | Proposta | prévia + proposta de US$ 400 enviadas | eu |
| `ganho` | Ganho | pagou | eu |
| `perdido` | Perdido | sem resposta após 3 msgs, recusou ou opt-out | WF Follow-up / Agente |
