# Referência da API

A API REST está disponível em `http://localhost:8000` (dev). Todos os endpoints protegidos exigem autenticação via cookie JWT ou header `Authorization: Bearer upk_...`.

A documentação interativa completa (Swagger UI) está disponível em:
```
http://localhost:8000/docs
```

---

## Autenticação

### Login

```http
POST /api/v1/auth/login
Content-Type: application/json

{"email": "user@exemplo.com", "password": "senha"}
```

Resposta: seta o cookie `access_token` (HTTP-only, Secure, SameSite=strict) e retorna os dados do usuário.

> **Rate limit:** 5 req/min por IP.

### Logout

```http
POST /api/v1/auth/logout
```

### Setup inicial

```http
POST /api/v1/auth/setup
```

Cria o primeiro administrador. Retorna `409` se já existir algum usuário.

> **Rate limit:** 5 req/min por IP.

### Status do setup

```http
GET /api/v1/auth/setup-status
```

Retorna `{"required": true}` se nenhum usuário existir ainda.

### API Key

```http
Authorization: Bearer upk_<chave>
```

---

## Serviços

| Método | Endpoint | Auth | Descrição |
|--------|----------|------|-----------|
| GET | `/api/v1/services/` | user | Listar serviços |
| POST | `/api/v1/services/` | admin | Criar serviço |
| POST | `/api/v1/services/import` | admin | Importar serviços em massa — `{"services": [...]}` ¹ |
| GET | `/api/v1/services/{id}` | user | Detalhes do serviço |
| PUT | `/api/v1/services/{id}` | admin | Editar serviço |
| DELETE | `/api/v1/services/{id}` | admin | Excluir serviço |
| POST | `/api/v1/services/{id}/pause` | admin | Pausar serviço |
| POST | `/api/v1/services/{id}/resume` | admin | Retomar serviço |
| POST | `/api/v1/services/{id}/clone` | admin | Clonar serviço |
| GET | `/api/v1/services/{id}/history` | user | Histórico de checks paginado |
| GET | `/api/v1/services/{id}/events` | user | Histórico de eventos |
| GET | `/api/v1/services/{id}/metrics` | user | Métricas agregadas |
| GET | `/api/v1/services/{id}/summary` | user | Resumo de uptime e latência |
| GET | `/api/v1/services/{id}/reliability` | user | Dados de confiabilidade por período |
| GET | `/api/v1/services/{id}/latency-percentiles` | user | Percentis de latência (p50/p95/p99) |
| GET | `/api/v1/services/{id}/config` | user | Ler configuração individual |
| PUT | `/api/v1/services/{id}/config` | admin | Salvar sobrescrita de configuração |
| GET | `/api/v1/services/{id}/dependents` | user | Serviços que dependem deste |

¹ Rate limit: 10 req/min por IP.

### Operações em lote (admin)

Todos aceitam `{"ids": [1, 2, 3]}` — máximo 100 IDs por requisição.

| Método | Endpoint | Descrição |
|--------|----------|-----------|
| POST | `/api/v1/services/batch/pause` | Pausar vários serviços |
| POST | `/api/v1/services/batch/resume` | Retomar vários serviços |
| POST | `/api/v1/services/batch/delete` | Excluir vários serviços |
| POST | `/api/v1/services/batch/config` | Aplicar configuração a vários serviços |

### Janelas de manutenção

| Método | Endpoint | Auth | Descrição |
|--------|----------|------|-----------|
| GET | `/api/v1/services/{id}/maintenance` | user | Listar janelas de manutenção |
| POST | `/api/v1/services/{id}/maintenance` | admin | Criar janela (campo `recurrence_rule` opcional — RRULE iCal) |
| DELETE | `/api/v1/services/{id}/maintenance/{wid}` | admin | Excluir janela |

### Incidentes

| Método | Endpoint | Auth | Descrição |
|--------|----------|------|-----------|
| GET | `/api/v1/services/{id}/incidents` | user | Listar incidentes |
| POST | `/api/v1/services/{id}/incidents` | admin | Criar incidente manual |
| POST | `/api/v1/services/{id}/incidents/{iid}/updates` | admin | Adicionar update (máx. 100 por incidente) |
| POST | `/api/v1/services/{id}/incidents/{iid}/resolve` | admin | Resolver incidente |

### Status Pages (admin)

| Método | Endpoint | Auth | Descrição |
|--------|----------|------|-----------|
| GET | `/api/v1/services/status-pages` | user | Listar status pages |
| POST | `/api/v1/services/status-pages` | admin | Criar status page |
| PUT | `/api/v1/services/status-pages/{pid}` | admin | Editar status page |
| DELETE | `/api/v1/services/status-pages/{pid}` | admin | Excluir status page |

Campos aceitos em criação/edição: `slug`, `title`, `description`, `service_ids`, `logo_url`, `primary_color`, `custom_domain`, `password`.

> - `password: null` — mantém senha existente (no update)
> - `password: ""` — remove a senha
> - `password: "valor"` — define/substitui senha (bcrypt)

---

## Alertas

| Método | Endpoint | Auth | Descrição |
|--------|----------|------|-----------|
| GET | `/api/v1/alerts/` | user | Listar alertas (filtros: `status`, `service_id`) |
| POST | `/api/v1/alerts/{id}/acknowledge` | user | Reconhecer (ACK) um alerta ativo |
| GET | `/api/v1/alerts/rules` | user | Listar regras de alerta |
| POST | `/api/v1/alerts/rules` | admin | Criar regra de alerta |
| PUT | `/api/v1/alerts/rules/{id}` | admin | Editar regra |
| DELETE | `/api/v1/alerts/rules/{id}` | admin | Excluir regra |
| GET | `/api/v1/alerts/silences` | user | Listar silences |
| POST | `/api/v1/alerts/silences` | admin | Criar silence |
| DELETE | `/api/v1/alerts/silences/{id}` | admin | Excluir silence |

---

## Escalation Policies (admin)

| Método | Endpoint | Auth | Descrição |
|--------|----------|------|-----------|
| GET | `/api/v1/escalation-policies/` | admin | Listar políticas de escalonamento |
| POST | `/api/v1/escalation-policies/` | admin | Criar política |
| GET | `/api/v1/escalation-policies/{id}` | admin | Detalhes da política |
| PUT | `/api/v1/escalation-policies/{id}` | admin | Editar política |
| DELETE | `/api/v1/escalation-policies/{id}` | admin | Excluir política |

**Payload de criação/edição:**

```json
{
  "name": "Critical On-Call",
  "service_id": null,
  "enabled": true,
  "steps": [
    { "step_order": 1, "delay_minutes": 5,  "channel": "slack",  "target": "" },
    { "step_order": 2, "delay_minutes": 15, "channel": "email",  "target": "ops@example.com" },
    { "step_order": 3, "delay_minutes": 30, "channel": "webhook","target": "https://example.com/oncall" }
  ]
}
```

Canais aceitos: `slack`, `discord`, `teams`, `telegram`, `email`, `webhook`. `target` vazio usa a configuração global do canal.

---

## API Keys

| Método | Endpoint | Auth | Descrição |
|--------|----------|------|-----------|
| GET | `/api/v1/api-keys/` | user | Listar suas API Keys |
| POST | `/api/v1/api-keys/` | user | Criar API Key |
| DELETE | `/api/v1/api-keys/{id}` | user | Revogar API Key |

---

## Grupos

| Método | Endpoint | Auth | Descrição |
|--------|----------|------|-----------|
| GET | `/api/v1/groups/` | user | Listar grupos |
| POST | `/api/v1/groups/` | admin | Criar grupo |
| PUT | `/api/v1/groups/{id}` | admin | Editar grupo |
| DELETE | `/api/v1/groups/{id}` | admin | Excluir grupo |

---

## Configurações

| Método | Endpoint | Auth | Descrição |
|--------|----------|------|-----------|
| GET | `/api/v1/settings/` | user | Ler configurações globais |
| PUT | `/api/v1/settings/` | admin | Atualizar configurações globais (inclui `weekly_report_enabled`) |
| DELETE | `/api/v1/settings/history` | admin | Limpar histórico de checks |

---

## Analytics

> **Rate limits:** GET `/analytics/` e `/analytics/heatmap` — 60 req/min. `/analytics/export` — 30 req/min por IP.

| Método | Endpoint | Auth | Descrição |
|--------|----------|------|-----------|
| GET | `/api/v1/analytics/` | user | KPIs, uptime por serviço, latência, incidentes (`?days=N`, 1–90) |
| GET | `/api/v1/analytics/heatmap` | user | Heatmap de uptime por dia/hora (`?days=N`) |
| GET | `/api/v1/analytics/export` | user | Exportar relatório CSV (`?days=N`) |

---

## Usuários (admin)

> **Rate limit:** `POST /users/` — 20 req/min por IP.

| Método | Endpoint | Auth | Descrição |
|--------|----------|------|-----------|
| GET | `/api/v1/users/` | admin | Listar usuários |
| POST | `/api/v1/users/` | admin | Criar usuário |
| PUT | `/api/v1/users/{id}` | admin | Editar usuário |
| DELETE | `/api/v1/users/{id}` | admin | Excluir usuário (hard delete) |
| POST | `/api/v1/users/{id}/deactivate` | admin | Desativar conta (soft — bloqueia login sem excluir) |
| POST | `/api/v1/users/{id}/reactivate` | admin | Reativar conta desativada |
| PUT | `/api/v1/users/me/password` | user | Trocar própria senha |
| PUT | `/api/v1/users/{id}/password` | admin | Redefinir senha de outro usuário |

---

## Status Pages (público — sem autenticação)

| Método | Endpoint | Auth | Descrição |
|--------|----------|------|-----------|
| GET | `/api/v1/public/status/{slug}` | none | Dados da Status Page (`?p=senha` para páginas protegidas) |
| GET | `/api/v1/public/by-domain/{domain}` | none | Mesmos dados, lookup por `custom_domain` |
| GET | `/api/v1/public/status/{slug}/feed.xml` | none | Atom 1.0 feed de eventos (Cache-Control: 60 s) |
| POST | `/api/v1/public/status/{slug}/subscribe` | none | Inscrever e-mail para notificações |
| GET | `/api/v1/public/status/{slug}/confirm/{token}` | none | Confirmar inscrição |
| GET | `/api/v1/public/status/{slug}/unsubscribe/{token}` | none | Cancelar inscrição |

**Proteção por senha:**

| Situação | Status |
|----------|--------|
| Página protegida, sem `?p=` | `401 {"detail": "password_required"}` |
| Senha incorreta | `403 {"detail": "Incorrect password"}` |
| Senha correta | `200` com dados normais |

---

## Heartbeat (público — sem autenticação)

```http
POST /api/v1/public/heartbeat/{token}
```

Registra o ping de um serviço do tipo Heartbeat. O token é gerado automaticamente na criação do serviço e exibido em Service Details.

**Resposta:**
```json
{"ok": true, "service": "Backup diário", "status": "UP"}
```

---

## Eventos e Auditoria

| Método | Endpoint | Auth | Descrição |
|--------|----------|------|-----------|
| GET | `/api/v1/events/` | user | Log de eventos de status |
| GET | `/api/v1/audit/` | admin | Log de auditoria de ações administrativas |
| GET | `/api/v1/audit/export` | user | Exportar log em CSV (filtros: `action`, `user_id`, `since`, `until`) |

---

## Badge (público)

```http
GET /api/v1/public/badge/{service_id}
```

Retorna um badge SVG com o status atual do serviço. Útil para embutir em READMEs.

---

## Locations (admin)

| Método | Endpoint | Auth | Descrição |
|--------|----------|------|-----------|
| GET | `/api/v1/locations/` | admin | Listar localizações registradas |
| POST | `/api/v1/locations/` | admin | Criar localização (retorna token `uloc_...` — exibido uma vez) |
| DELETE | `/api/v1/locations/{id}` | admin | Remover localização |
| POST | `/api/v1/locations/check-result` | location token | Worker posta resultado de check |

### Endpoint do worker

```http
POST /api/v1/locations/check-result
Authorization: Bearer uloc_<token>
Content-Type: application/json

{"service_id": 1, "status": "DOWN", "latency": 43.2}
```

Resposta: `{"ok": true, "location": "eu-west-1", "service_id": 1}`

### Como funciona

1. Crie uma localização no painel e copie o token gerado.
2. Execute o agente `uptime_agent/agent.py` num host remoto com `WORKER_TOKEN=uloc_...`.
3. Configure `min_locations_down` no serviço (ex: `2`) para exigir que N localizações concordem antes de disparar alerta.

---

## Métricas Prometheus

```http
GET /api/v1/metrics/
```

Retorna métricas no formato de exposição do Prometheus (`text/plain; version=0.0.4`). Não requer autenticação — compatível com scrapers Prometheus sem configuração adicional.

### Métricas exportadas

| Métrica | Tipo | Descrição |
|---------|------|-----------|
| `uptime_service_status` | gauge | Status numérico: `1`=UP, `0.5`=DEGRADED, `0`=DOWN, `-1`=MAINTENANCE, `-2`=PAUSED |
| `uptime_service_latency_ms` | gauge | Latência do último check em milissegundos |
| `uptime_checks_total` | counter | Total de checks registrados para o serviço |
| `uptime_service_paused` | gauge | `1` se pausado, `0` se ativo |

Labels em todas as métricas: `service` (nome), `id` (ID numérico), `url` (para `status` e `latency`).

### Exemplo de saída

```
# HELP uptime_service_status Current service status (1=UP, 0.5=DEGRADED, 0=DOWN, ...)
# TYPE uptime_service_status gauge
uptime_service_status{service="API Principal",id="1",url="https://api.exemplo.com"} 1
uptime_service_status{service="Worker ETL",id="2",url="https://etl.interno"} 0.5

# HELP uptime_service_latency_ms Latest check latency in milliseconds
# TYPE uptime_service_latency_ms gauge
uptime_service_latency_ms{service="API Principal",id="1",url="https://api.exemplo.com"} 43.200

# HELP uptime_checks_total Total number of checks recorded for the service
# TYPE uptime_checks_total counter
uptime_checks_total{service="API Principal",id="1"} 8640

# HELP uptime_service_paused Whether the service is paused (1=paused, 0=active)
# TYPE uptime_service_paused gauge
uptime_service_paused{service="API Principal",id="1"} 0
```

### Configuração Prometheus

```yaml
scrape_configs:
  - job_name: uptime-monitor
    scrape_interval: 30s
    static_configs:
      - targets: ["localhost:8000"]
    metrics_path: /api/v1/metrics/
```

---

## Screenshots (F14)

Requires `screenshot_on_failure` enabled in settings and Playwright/Chromium installed in the API container.

### Get latest screenshot for a service

```http
GET /api/v1/services/{service_id}/screenshot/latest
Authorization: Bearer <token>
```

Returns the most recent PNG screenshot captured when the service went DOWN. Responds with `404` if no screenshot is available.

Screenshots are stored in `SCREENSHOT_DIR` (default `/app/screenshots`) and rotated — at most `SCREENSHOT_KEEP_MAX` (default `5`) per service.

---

## Health check

```http
GET /health_check
```

Retorna `{"status": "Running"}` sem autenticação. Útil para probes de load balancer.
