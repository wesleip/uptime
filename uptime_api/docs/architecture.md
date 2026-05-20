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
    │   ├── migrations/     # Alembic (versionamento de schema)
    │   ├── routers/        # Um arquivo por domínio de recurso
    │   ├── schemas/        # Pydantic schemas de request/response
    │   ├── services/
    │   │   └── monitor.py  # Loop de monitoramento assíncrono
    │   └── utils/
    │       └── ssrf.py     # Validação SSRF para URLs de webhook
    ├── docs/               # Esta documentação (MkDocs)
    └── mkdocs.yml
```

---

## Monitor loop

O arquivo `services/monitor.py` contém a função `monitor_loop()`, lançada como background task no startup da aplicação FastAPI (`lifespan`).

```
monitor_loop()
  └─ _tick()  ← chamado a cada segundo
       ├─ Carrega configurações e snapshots de serviços do banco
       ├─ Filtra serviços que estão no prazo de verificação
       ├─ Dispara checks em paralelo (asyncio.gather):
       │    ├─ _do_check()  → HTTP / TCP / Ping / DNS / WebSocket
       │    ├─ _check_ssl() → validade do certificado TLS
       │    └─ _check_domain() → validade do domínio
       ├─ Calcula novo status via calculate_status()
       ├─ Aplica detecção de anomalia (se habilitada)
       ├─ Persiste CheckORM e EventORM no banco
       └─ Dispara _notify() se houve mudança de status
```

### Tipos de check suportados

| Tipo | Campo `monitor_type` | Descrição |
|------|----------------------|-----------|
| HTTP/HTTPS | `HTTP` | Requisição HTTP com verificação de status code e keyword |
| TCP | `TCP` | Conexão TCP raw (porta configurável) |
| Ping (ICMP) | `PING` | Ping via subprocess |
| DNS | `DNS` | Resolução de registro DNS com valor esperado |
| WebSocket | `WEBSOCKET` | Conexão WS e medição de latência |

---

## Modelos de status

Cada serviço tem um dos seguintes status:

| Status | Significado |
|--------|-------------|
| `UP` | Serviço respondendo dentro dos thresholds de latência |
| `DEGRADED` | Latência alta ou falhas intermitentes |
| `DOWN` | Falhas consecutivas acima do threshold |
| `MAINTENANCE` | Dentro de uma janela de manutenção configurada |

---

## Autenticação e segurança

O sistema usa **JWT (HS256)** armazenado em cookie HTTP-only (`access_token`, SameSite=strict, Secure por padrão). Toda rota protegida usa a dependência `get_current_user`, que também aceita **API Keys** via header `Authorization: Bearer upk_...`.

Rotas admin exigem adicionalmente a dependência `require_admin`. Contas desativadas (`is_active=false`) são rejeitadas em ambos os fluxos com `403`.

### Validações de startup

Na inicialização, a aplicação verifica e recusa subir se:

- `SECRET_KEY` não estiver definida
- `SECRET_KEY` tiver menos de 32 caracteres
- `SECRET_KEY` for um valor padrão conhecido (`changeme`, `secret`, `change-me-in-production-please` etc.)

Avisos de configuração insegura são emitidos nos logs quando:
- `DATABASE_URL` usa credenciais padrão (`uptime:uptime`)
- `COOKIE_INSECURE=true` está ativo (HTTP sem Secure)
- `ALLOWED_ORIGINS` contém `*`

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

URLs de webhook (Slack, Discord, webhook genérico) são validadas em `utils/ssrf.py` tanto no schema Pydantic (request time) quanto em `_send_webhook` (runtime):

- Obrigam uso de `https://`
- Resolvem o hostname e rejeitam IPs em faixas privadas/reservadas: `127.0.0.0/8`, `10.0.0.0/8`, `172.16.0.0/12`, `192.168.0.0/16`, `169.254.0.0/16` (AWS metadata), `100.64.0.0/10` e equivalentes IPv6

---

## Banco de dados

Schema gerenciado com **Alembic**. Principais tabelas:

| Tabela | Conteúdo |
|--------|----------|
| `users` | Contas de usuário (`is_active` para soft deactivation) |
| `api_keys` | Chaves de API por usuário |
| `services` | Serviços monitorados |
| `service_groups` | Grupos de serviços |
| `checks` | Histórico de verificações (status + latência) |
| `events` | Mudanças de status (log de eventos) |
| `incidents` | Incidentes com updates de status |
| `alert_rules` | Regras de alerta por serviço |
| `alert_silences` | Períodos de silêncio de alertas |
| `alerts` | Alertas ativos e resolvidos |
| `settings` | Configuração global (singleton, id=1) |
| `maintenance_windows` | Janelas de manutenção |
| `status_pages` | Páginas de status públicas |
| `audit_log` | Log de auditoria de ações administrativas |
