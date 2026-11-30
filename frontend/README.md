# frontend

React SPA do Uptime Monitor. Construído com Vite + TypeScript + Tailwind CSS v4.

## Início rápido

```bash
npm install
npm run dev        # dev server em http://localhost:5173
```

## Comandos

```bash
npm run dev        # Vite dev server com HMR
npm run build      # TypeScript + Vite build de produção (output: dist/)
npm run lint       # ESLint
npm run test       # Testes unitários (node:test, sem dependências extras)
npm run preview    # Preview do build de produção
```

## Marca

Logo, nome e cor do produto ficam em `public/brand/config.json` e são aplicados
em runtime, sem rebuild. Veja `uptime_api/docs/branding.md`.

## Variável de ambiente

| Variável | Padrão | Descrição |
|----------|--------|-----------|
| `VITE_API_BASE_URL` | `http://localhost:8000` | URL base da API backend |

Crie um arquivo `.env.local` na raiz do frontend para sobrescrever em desenvolvimento.
