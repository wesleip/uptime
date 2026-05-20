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

Resposta: seta o cookie `access_token` (HTTP-only) e retorna os dados do usuário.

### Logout

```http
POST /api/v1/auth/logout
```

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
| POST | `/api/v1/services/import` | admin | Importar serviços em massa (JSON) |
| GET | `/api/v1/services/{id}` | user | Detalhes do serviço |
| PUT | `/api/v1/services/{id}` | admin | Editar serviço |
| DELETE | `/api/v1/services/{id}` | admin | Excluir serviço |
| GET | `/api/v1/services/{id}/checks` | user | Histórico de checks |
| GET | `/api/v1/services/{id}/events` | user | Histórico de eventos |
| POST | `/api/v1/services/{id}/pause` | admin | Pausar serviço |
| POST | `/api/v1/services/{id}/resume` | admin | Retomar serviço |
| POST | `/api/v1/services/{id}/clone` | admin | Clonar serviço |

---

## Alertas

| Método | Endpoint | Auth | Descrição |
|--------|----------|------|-----------|
| GET | `/api/v1/alerts/` | user | Listar alertas (filtros: status, service_id) |
| GET | `/api/v1/alerts/rules` | user | Listar regras de alerta |
| POST | `/api/v1/alerts/rules` | admin | Criar regra de alerta |
| PUT | `/api/v1/alerts/rules/{id}` | admin | Editar regra |
| DELETE | `/api/v1/alerts/rules/{id}` | admin | Excluir regra |
| GET | `/api/v1/alerts/silences` | user | Listar silences |
| POST | `/api/v1/alerts/silences` | admin | Criar silence |
| DELETE | `/api/v1/alerts/silences/{id}` | admin | Excluir silence |

---

## API Keys

| Método | Endpoint | Auth | Descrição |
|--------|----------|------|-----------|
| GET | `/api/v1/api-keys/` | user | Listar suas API Keys |
| POST | `/api/v1/api-keys/` | user | Criar API Key |
| DELETE | `/api/v1/api-keys/{id}` | user | Revogar API Key |

---

## Configurações

| Método | Endpoint | Auth | Descrição |
|--------|----------|------|-----------|
| GET | `/api/v1/settings/` | user | Ler configurações globais |
| PUT | `/api/v1/settings/` | admin | Atualizar configurações globais |
| DELETE | `/api/v1/settings/history` | admin | Limpar histórico de checks |

---

## Analytics

| Método | Endpoint | Auth | Descrição |
|--------|----------|------|-----------|
| GET | `/api/v1/analytics/` | user | KPIs, uptime por serviço, latência, incidentes, heatmap base (query param: `?days=N`) |
| GET | `/api/v1/analytics/heatmap` | user | Dados do heatmap de uptime (query param: `?days=N`) |
| GET | `/api/v1/analytics/export` | user | Exportar relatório CSV (query param: `?days=N`) |

---

## Usuários (admin)

| Método | Endpoint | Auth | Descrição |
|--------|----------|------|-----------|
| GET | `/api/v1/users/` | admin | Listar usuários |
| POST | `/api/v1/users/` | admin | Criar usuário |
| PUT | `/api/v1/users/{id}` | admin | Editar usuário |
| DELETE | `/api/v1/users/{id}` | admin | Excluir usuário (hard delete) |
| POST | `/api/v1/users/{id}/deactivate` | admin | Desativar conta (soft delete) |
| POST | `/api/v1/users/{id}/reactivate` | admin | Reativar conta |
| PUT | `/api/v1/users/me/password` | user | Trocar própria senha |

---

## Status Pages (público)

| Método | Endpoint | Auth | Descrição |
|--------|----------|------|-----------|
| GET | `/api/v1/public/status/{slug}` | none | Dados da Status Page |
| GET | `/api/v1/public/status/{slug}/feed.xml` | none | Atom feed de eventos de status |

---

## Eventos e Auditoria

| Método | Endpoint | Auth | Descrição |
|--------|----------|------|-----------|
| GET | `/api/v1/events/` | user | Log de eventos |
| GET | `/api/v1/audit/` | admin | Log de auditoria |
| GET | `/api/v1/audit/export` | user | Exportar log de auditoria em CSV (filtros: action, user_id, since, until) |
