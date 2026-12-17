# Remaking SDR — Prospecção automática no WhatsApp

SDR de IA que aborda empresas brasileiras nos EUA pelo WhatsApp e oferece **site de alta conversão por US$ 400 (pagamento único)**.

| Arquivo | O que é |
|---|---|
| [PLANO.md](PLANO.md) | Plano passo a passo (fases 0 a 6) — **comece aqui** |
| [pipeline/index.html](pipeline/index.html) | Pipeline Kanban dos leads. Abre com dois cliques, sem instalar nada |
| [pipeline/schema.md](pipeline/schema.md) | Colunas da planilha mestre e etapas do funil |
| [pipeline/leads-modelo.csv](pipeline/leads-modelo.csv) | Modelo de CSV pra importar no pipeline / Google Sheets |
| [copy/abordagem.md](copy/abordagem.md) | Mensagens do SDR: abertura, follow-ups, objeções, opt-out |
| [n8n/README.md](n8n/README.md) | Arquitetura dos workflows do n8n |
| `data/` | Listas reais de leads. **Fica fora do git** (repo público) |

## Usar o pipeline

1. Abrir `pipeline/index.html` no Chrome.
2. **Importar CSV** — aceita o modelo ou listas com colunas tipo `Name`, `Phone`, `City`, `State`, `Website` (reconhece sozinho). Duplicados pelo telefone são ignorados.
3. Arrastar os cards entre as etapas. Clicar no card abre os detalhes e o link do WhatsApp.
4. Os dados ficam salvos no navegador. **Exportar CSV** pra backup ou pra subir no Google Sheets.
5. Fase 6: botão **Webhook n8n** liga o pipeline direto na planilha.
