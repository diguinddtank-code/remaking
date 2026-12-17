# Remaking SDR — Prospecção automática no WhatsApp

SDR de IA que aborda empresas brasileiras nos EUA pelo WhatsApp e oferece **site de alta conversão por US$ 400 (pagamento único)**.

| Arquivo | O que é |
|---|---|
| [PLANO.md](PLANO.md) | Plano passo a passo (fases 0 a 6) — **comece aqui** |
| **remaking.vercel.app/pipeline** | Pipeline Kanban + visão geral (código em [`../pipeline-app`](../pipeline-app)) |
| [pipeline/schema.md](pipeline/schema.md) | Colunas da planilha mestre e etapas do funil |
| [pipeline/leads-modelo.csv](pipeline/leads-modelo.csv) | Modelo de CSV pra importar no pipeline / Google Sheets |
| [copy/abordagem.md](copy/abordagem.md) | Mensagens do SDR: abertura, follow-ups, objeções, opt-out |
| [n8n/README.md](n8n/README.md) | Arquitetura dos workflows do n8n |
| [scripts/evolution.mjs](scripts/evolution.mjs) | Evolution API: status, QR Code, webhook e checagem de WhatsApp em lote |
| `data/` | Listas reais de leads. **Fica fora do git** (repo público) |

## Usar o pipeline

- No ar: **https://remaking.vercel.app/pipeline** (não aparece no Google).
- Local: `npm install` e `npm run dev` na raiz do repo → http://localhost:3000/pipeline/
- **Importar CSV**: reconhece sozinho colunas tipo `Name`, `Phone`, `City`, `State`, `Website` (Outscraper, Sheets, Excel). Telefone duplicado é ignorado.
- Arrasta os cards entre etapas (no celular: segura o card ~0,3s e arrasta, ou abre o card e troca a etapa).
- Os leads ficam salvos no navegador. **Exportar CSV** pra backup. Na Fase 6, a engrenagem liga o pipeline direto na planilha via n8n.

## Evolution API

Copie `.env.example` para `.env` (fica fora do git) e cole a API key. Depois, dentro de `prospeccao/`:

```
node scripts/evolution.mjs status                    # servidor + instâncias
node scripts/evolution.mjs estado                    # instância "remaking" conectada?
node scripts/evolution.mjs qr                        # QR Code novo se desconectar
node scripts/evolution.mjs checar data/lista.csv     # marca WhatsApp=SIM/NAO em lote
```
