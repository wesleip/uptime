# uptime_api

Backend FastAPI do Uptime Monitor. Loop de monitoramento assíncrono com PostgreSQL e sistema de notificações multicanal.

## Requisitos

- Python ≥ 3.11
- [Poetry](https://python-poetry.org/)
- PostgreSQL 16 (via Docker: `docker compose -f ../docker-compose.dev.yml up -d`)

## Início rápido

```bash
cp .env.example .env          # edite DATABASE_URL e SECRET_KEY
poetry install
poetry run alembic upgrade head
poetry run uvicorn uptime_api.app:app --reload
```

API disponível em `http://localhost:8000` — Swagger em `http://localhost:8000/docs`.

## Documentação

```bash
poetry run mkdocs serve --port 8001
```

Documentação disponível em `http://localhost:8001`.

## Comandos úteis

```bash
poetry run alembic revision --autogenerate -m "descrição"   # nova migration
poetry run alembic upgrade head                              # aplicar migrations
poetry run alembic downgrade -1                              # reverter última migration
```

## Variáveis de ambiente

Ver `docs/settings.md` ou o arquivo `.env.example`.
