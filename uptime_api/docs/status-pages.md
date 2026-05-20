# Status Pages

Status Pages são páginas públicas que exibem o status de um conjunto de serviços para usuários externos — sem necessidade de login.

---

## Criar uma Status Page

1. Acesse **Status Pages** no sidebar (admin)
2. Clique em **+ New Status Page**
3. Configure:
   - **Name** — título da página
   - **Slug** — identificador na URL (ex.: `minha-empresa`)
   - **Description** — texto exibido no topo
   - **Services** — selecione quais serviços aparecerão
   - **Branding** — logo e cores personalizadas (opcional)
4. Clique em **Save**

A página ficará disponível em:
```
/status/:slug
```

Exemplo: `https://seu-uptime.com/status/minha-empresa`

---

## O que a página exibe

- Status atual de cada serviço incluído (UP / DEGRADED / DOWN)
- Latência atual
- Histórico de eventos recentes (últimas mudanças de status)
- Uptime % do período
- Incidentes em andamento (se houver)

---

## Branding

Personalize a Status Page com:
- **Logo** — URL de imagem
- **Cor primária** — hex (ex.: `#3b82f6`)
- **Favicon** — URL de ícone

---

## Acesso público

A URL da Status Page não requer autenticação. Compartilhe com clientes, usuários finais ou stakeholders para comunicação transparente sobre o estado dos sistemas.

---

## Gerenciar serviços exibidos

Em qualquer momento, edite a Status Page para adicionar ou remover serviços. A mudança é refletida imediatamente.

---

## Atom feed

Cada Status Page expõe um feed Atom 1.0 com os eventos de status e incidentes das últimas 48 horas (máximo 50 entradas):

```
GET /api/v1/public/status/{slug}/feed.xml
```

O feed é público, sem autenticação, e retorna `Content-Type: application/atom+xml` com `Cache-Control: max-age=60`. Compatível com qualquer leitor RSS/Atom.
