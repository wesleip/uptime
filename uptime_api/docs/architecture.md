# Arquitetura

## Estrutura de diretórios

```
uptime/
├── frontend/               # React SPA (Vite + TypeScript)
│   └── src/
│       ├── pages/          # Páginas por funcionalidade
│       ├── components/     # Layout, ícones, UI compartilhada
│       ├── contexts/       # ThemeContext, NotificationContext
│       ├── routes/         # PrivateRoute, AdminRoute, AppRoutes
│       └── services/api.ts # Instância Axios configurada
│
└── uptime_api/             # FastAPI backend
    ├── uptime_api/
    │   ├── app.py          # Entry point, registro de routers e middlewares
    │   ├── auth/           # JWT, dependências de autenticação
    │   ├── database/       # Engine SQLAlchemy, modelos ORM
    │   ├── limiter.py      # Instância SlowAPI compartilhada
    │   ├── migrations/     # Alembic (versionamento de schema, 0001–0031)
    │   ├── routers/        # Um arquivo por domínio de recurso
    │   ├── schemas/        # Pydantic schemas de request/response
    │   ├── services/
    │   │   └── monitor.py  # Loop de monitoramento assíncrono
    │   └── utils/
    │       ├── audit.py    # Helper de auditoria compartilhado
    │       ├── deps.py     # Validação de dependências circulares
    │       └── ssrf.py     # Validação SSRF para URLs de webhook
    ├── docs/               # Esta documentação (MkDocs)
    └── mkdocs.yml
```

---

## Monitor loop

O arquivo `services/monitor.py` contém a função `monitor_loop()`, lançada como background task no startup da aplicação FastAPI (`lifespan`).

```
monitor_loop()
  ├─ _tick()  ← chamado a cada segundo
  │    ├─ Carrega configurações, snapshots de serviços e políticas de escalonamento do banco
  │    ├─ _check_heartbeat_timeouts() — verifica timeout de serviços HEARTBEAT
  │    ├─ Filtra serviços não-HEARTBEAT que estão no prazo de verificação
  │    ├─ Dispara checks em paralelo (asyncio.gather):
  │    │    ├─ _do_check()  → HTTP / TCP / ICMP / DNS / WebSocket
  │    │    ├─ _check_ssl() → validade do certificado TLS
  │    │    └─ _check_domain() → validade do domínio
  │    ├─ Calcula novo status via calculate_status()
  │    ├─ Aplica detecção de anomalia (se habilitada)
  │    ├─ Persiste CheckORM e EventORM no banco
  │    └─ Dispara _notify() + _notify_subscribers() se houve mudança de status
  │         └─ _notify() envia: Webhook, Slack, Discord, Teams, Telegram,
  │                             PagerDuty, OpsGenie, Email
  │              (PagerDuty e OpsGenie também enviam resolve na recuperação)
  │
  ├─ _run_escalation_check()  ← chamado a cada tick
  │    └─ Busca alertas ACTIVE com next_escalation_at ≤ agora
  │         ├─ Carrega política e steps associados
  │         ├─ Dispara _fire_escalation_step() para o step atual
  │         └─ Avança para o próximo step ou encerra o escalonamento
  │
  ├─ _advance_recurring_windows()  ← a cada 5 minutos
  │    └─ Gera próxima ocorrência de janelas de manutenção recorrentes
  │
  └─ _purge_old_checks()  ← a cada 24 horas
       └─ Remove checks mais antigos que check_retention_days
```

### Tipos de check suportados

| Tipo | Campo `monitor_type` | Descrição |
|------|----------------------|-----------|
| HTTP/HTTPS | `HTTP` | Requisição HTTP com verificação de status code e keyword |
| TCP | `TCP` | Conexão TCP raw (porta configurável) |
| Ping (ICMP) | `ICMP` | Ping via subprocess (avg de 3 pacotes) |
| DNS | `DNS` | Resolução de registro DNS com valor esperado |
| WebSocket | `WEBSOCKET` | Conexão WS/WSS e medição de latência |
| Heartbeat | `HEARTBEAT` | Monitoramento passivo — serviço faz POST a uma URL única; timeout → DOWN |

### Heartbeat timeout

Para serviços do tipo `HEARTBEAT`, `_check_heartbeat_timeouts()` é chamado a cada tick:

- Se `now - last_ping > check_interval` → status `DOWN` + evento
- Se status estava `DOWN`/`DEGRADED` e ping recente → status `UP` + evento
- O check HTTP/TCP não é executado para esses serviços

### Janelas de manutenção recorrentes

`_advance_recurring_windows()` roda a cada 5 minutos:

1. Busca janelas com `recurrence_rule IS NOT NULL` que expiraram nos últimos 10 minutos
2. Usa `dateutil.rrulestr(rule, dtstart=start_at).after(start_at)` para calcular a próxima ocorrência
3. Cria nova janela com a mesma duração e regra
4. Remove a regra da janela expirada para evitar reprocessamento

---

## Modelos de status

| Status | Significado |
|--------|-------------|
| `UP` | Serviço respondendo dentro dos thresholds de latência |
| `DEGRADED` | Latência alta ou falhas intermitentes |
| `DOWN` | Falhas consecutivas acima do threshold (ou timeout de heartbeat) |
| `MAINTENANCE` | Dentro de uma janela de manutenção configurada |
| `PAUSED` | Monitoramento suspenso manualmente |

---

## Autenticação e segurança

O sistema usa **JWT (HS256)** armazenado em cookie HTTP-only (`access_token`, SameSite=strict, Secure por padrão). Toda rota protegida usa a dependência `get_current_user`, que também aceita **API Keys** via header `Authorization: Bearer upk_...`.

Rotas admin exigem adicionalmente a dependência `require_admin`. Contas desativadas (`is_active=false`) são rejeitadas em ambos os fluxos com `403`.

### Validações de startup

Na inicialização, a aplicação recusa subir se:

- `SECRET_KEY` não estiver definida
- `SECRET_KEY` tiver menos de 32 caracteres
- `SECRET_KEY` for um valor padrão conhecido (`changeme`, `secret`, `change-me-in-production-please` etc.)

### Rate limiting

Endpoints sensíveis são protegidos com [SlowAPI](https://github.com/laurentS/slowapi) (chave por IP remoto):

| Endpoint | Limite |
|----------|--------|
| `POST /auth/login` | 5 req/min |
| `POST /auth/setup` | 5 req/min |
| `POST /users/` | 20 req/min |
| `POST /services/import` | 10 req/min |
| `GET /analytics/` | 60 req/min |
| `GET /analytics/export` | 30 req/min |
| `GET /analytics/heatmap` | 60 req/min |

Respostas acima do limite retornam `429 Too Many Requests`.

### Proteção SSRF

URLs de webhook são validadas em `utils/ssrf.py` no schema Pydantic (request time) e em `_send_webhook` (runtime):

- Obrigam uso de `https://`
- Resolvem o hostname e rejeitam IPs em faixas privadas: `127.0.0.0/8`, `10.0.0.0/8`, `172.16.0.0/12`, `192.168.0.0/16`, `169.254.0.0/16`, `100.64.0.0/10` e equivalentes IPv6

---

## Banco de dados

Schema gerenciado com **Alembic** (migrations `0001`–`0031`). Principais tabelas:

| Tabela | Conteúdo |
|--------|----------|
| `users` | Contas de usuário (`is_active` para soft deactivation) |
| `api_keys` | Chaves de API por usuário |
| `services` | Serviços monitorados (`heartbeat_token`, `last_ping` para tipo HEARTBEAT) |
| `service_groups` | Grupos de serviços |
| `checks` | Histórico de verificações (status + latência) |
| `events` | Mudanças de status — índice em `service_id` |
| `incidents` | Incidentes com updates de status (máx. 100 updates por incidente) |
| `alert_rules` | Regras de alerta por serviço |
| `alert_silences` | Períodos de silêncio de alertas |
| `alerts` | Alertas ativos e resolvidos (campos `escalation_policy_id`, `escalation_step`, `next_escalation_at`) |
| `escalation_policies` | Políticas de escalonamento com steps como JSON |
| `settings` | Configuração global (singleton, id=1) — inclui Slack, Discord, Teams, Telegram, PagerDuty, OpsGenie, Email |
| `maintenance_windows` | Janelas de manutenção (`recurrence_rule` para recorrência iCal) |
| `status_pages` | Páginas de status (`custom_domain`, `password_hash`) |
| `status_page_subscribers` | Assinantes de e-mail por status page |
| `audit_log` | Log de auditoria de ações administrativas |
