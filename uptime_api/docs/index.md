# Uptime Monitor

Sistema de monitoramento de disponibilidade de serviços HTTP, TCP, DNS, Ping e WebSocket com dashboards em tempo real, alertas configuráveis e páginas de status públicas.

---

## Visão geral

O Uptime Monitor é uma aplicação full-stack de monitoramento de disponibilidade com alertas multicanal, políticas de escalonamento on-call e páginas de status públicas. Composta por:

| Camada | Tecnologia | Função |
|--------|------------|--------|
| Frontend | React 19 + Vite + Tailwind CSS 4 | Interface web (dashboard, alertas, configurações) |
| Backend | FastAPI + SQLAlchemy Async | API REST e loop de monitoramento |
| Banco de dados | PostgreSQL 16 | Armazenamento de checks, eventos, alertas e configurações |

---

## Como iniciar (desenvolvimento)

### Pré-requisitos

- Docker e Docker Compose
- Node.js ≥ 20
- Python ≥ 3.11 com [Poetry](https://python-poetry.org/)

### 1. Banco de dados

```bash
docker compose -f docker-compose.dev.yml up -d
```

### 2. Backend

```bash
cd uptime_api
cp .env.example .env          # edite conforme necessário
poetry install
poetry run alembic upgrade head
poetry run uvicorn uptime_api.app:app --reload
# API disponível em http://localhost:8000
```

> **SECRET_KEY obrigatória:** a aplicação recusa iniciar se `SECRET_KEY` não estiver definida, tiver menos de 32 caracteres ou for um valor padrão conhecido. Gere uma chave segura com:
> ```bash
> python -c "import secrets; print(secrets.token_hex(32))"
> ```

### 3. Frontend

```bash
cd frontend
npm install
npm run dev
# Interface disponível em http://localhost:5173
```

### 4. Documentação (esta página)

```bash
cd uptime_api
poetry run mkdocs serve --port 8001
# Docs disponíveis em http://localhost:8001
```

---

## Primeiro acesso

Se não houver usuários cadastrados, acesse `/setup` para criar o primeiro administrador.

Após login, você será direcionado ao **Dashboard**, que exibe o status de todos os serviços monitorados em tempo real.

---

## Seções desta documentação

- **[Arquitetura](architecture.md)** — estrutura do código, modelos de dados e fluxo de monitoramento
- **[Serviços](services.md)** — como cadastrar e configurar serviços monitorados
- **[Alertas e Notificações](alerts.md)** — regras de alerta, silenciamento, canais de notificação e políticas de escalonamento
- **[API Keys](api-keys.md)** — autenticação para automação e CI/CD
- **[Configurações](settings.md)** — parâmetros globais de monitoramento e notificação
- **[Marca e aparência](branding.md)** — logo, nome e cor do produto
- **[Analytics](analytics.md)** — métricas de uptime, latência e SLA
- **[Status Pages](status-pages.md)** — páginas públicas de status por serviço
- **[Referência da API](api.md)** — endpoints REST disponíveis
