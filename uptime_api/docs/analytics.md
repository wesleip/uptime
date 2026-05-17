# Analytics

A página **Analytics** (`/analytics`) exibe métricas agregadas de uptime, latência e disponibilidade de todos os serviços.

---

## Seletor de período

Use as pills no topo da página para filtrar o período de análise:

| Período | Descrição |
|---------|-----------|
| 24h | Últimas 24 horas |
| 7d | Últimos 7 dias |
| 30d | Últimos 30 dias |
| 90d | Últimos 90 dias (padrão) |

---

## KPIs globais

| Métrica | Cálculo |
|---------|---------|
| Overall uptime | % de checks com status UP em todos os serviços no período |
| Avg latency | Média de latência de todos os checks bem-sucedidos |
| Total incidents | Quantidade de eventos de mudança para DOWN |
| Services monitored | Total de serviços ativos (não pausados) |

---

## Uptime por serviço

Tabela com % de uptime individual, latência média, número de incidentes e status atual. Ordenada por uptime ascendente (piores no topo).

---

## Heatmap de disponibilidade

Visualização dia × hora mostrando a disponibilidade média em cada célula. Útil para identificar padrões horários de instabilidade.

- Verde escuro: alta disponibilidade
- Amarelo: degradação frequente
- Vermelho: muitas falhas

---

## SLA

Quando um serviço tem `sla_target` configurado (ex.: 99.9%), o badge indica:

- **SLA OK** — uptime atual ≥ meta
- **SLA VIOLADO** — uptime atual < meta

Configure o target SLA na edição do serviço.

---

## Exportar dados

Use o botão **Export** para baixar um relatório CSV com os dados do período selecionado (uptime por serviço, latência média, SLA status).
