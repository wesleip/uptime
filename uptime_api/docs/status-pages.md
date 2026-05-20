# Status Pages

Status Pages são páginas públicas que exibem o status de um conjunto de serviços para usuários externos — sem necessidade de login.

---

## Criar uma Status Page

1. Acesse **Status Pages** no sidebar (admin)
2. Clique em **+ New page**
3. Configure:
   - **Slug** — identificador na URL (ex.: `minha-empresa`)
   - **Title** — título da página
   - **Description** — texto exibido no topo (opcional)
   - **Custom domain** — domínio próprio para a página (opcional, ex.: `status.suaempresa.com`)
   - **Password** — senha de acesso para páginas corporativas internas (opcional)
   - **Branding** — logo e cor primária (opcional)
   - **Services** — selecione quais serviços aparecerão
4. Clique em **Create**

A página ficará disponível em:
```
/status/:slug
```

Exemplo: `https://seu-uptime.com/status/minha-empresa`

---

## O que a página exibe

- Status atual de cada serviço incluído (UP / DEGRADED / DOWN)
- Latência atual e uptime % dos últimos 90 dias
- Histórico diário de disponibilidade (barra interativa de 90 dias por serviço)
- Incidentes em andamento e histórico dos últimos 90 dias
- Janelas de manutenção agendadas e histórico das últimas 2 semanas
- Formulário de inscrição para notificações por e-mail (assinantes)

---

## Branding

Personalize a Status Page com:
- **Logo** — URL de imagem pública
- **Cor primária** — hex escolhido de paleta de presets (ex.: `#3b82f6`)

---

## Domínio personalizado

Para servir a página no próprio domínio da empresa (ex.: `status.suaempresa.com`):

1. Defina o campo **Custom domain** na configuração da status page (ex.: `status.suaempresa.com`)
2. Crie um registro CNAME apontando o domínio para o servidor do uptime
3. Acesse `status.suaempresa.com/status` — a aplicação resolve a página pelo Host header

**Endpoint de lookup por domínio:**
```
GET /api/v1/public/by-domain/{domain}
```
Retorna os mesmos dados de `/api/v1/public/status/{slug}`.

---

## Proteção por senha

Para páginas corporativas não públicas, configure uma **senha de acesso**:

1. Defina o campo **Password** na criação ou edição da status page
2. Visitantes verão uma tela de senha antes do conteúdo
3. A senha é validada via parâmetro `?p=` na query string (bcrypt, sem sessão)

**Comportamento da API:**

| Situação | Resposta |
|----------|----------|
| Página protegida, sem senha | `401 password_required` |
| Senha incorreta | `403 Incorrect password` |
| Senha correta | `200` com dados normais |

Para **remover** a senha: abra a edição da página e clique em **Remove password**.

Para **alterar** a senha: digite a nova senha no campo Password e salve — o hash anterior é substituído.

---

## Assinantes (notificações por e-mail)

Visitantes podem se inscrever para receber alertas de incidentes:

1. Preenchem o e-mail no formulário no rodapé da página
2. Recebem um e-mail de confirmação com link único
3. Após confirmar, passam a receber notificações em transições DOWN/UP dos serviços da página
4. Cada e-mail de notificação contém um link de cancelamento de inscrição

Requer `SMTP_HOST` configurado em `.env`. Veja [Settings](settings.md#smtp).

---

## Acesso público

A URL da Status Page não requer autenticação (exceto quando protegida por senha). Compartilhe com clientes, usuários finais ou stakeholders para comunicação transparente.

---

## Gerenciar serviços exibidos

Em qualquer momento, edite a Status Page para adicionar ou remover serviços. A mudança é refletida imediatamente.

---

## Atom feed

Cada Status Page expõe um feed Atom 1.0 com eventos de status e incidentes dos últimos 30 dias (máximo 50 entradas):

```
GET /api/v1/public/status/{slug}/feed.xml
```

Público, sem autenticação. Retorna `Content-Type: application/atom+xml` com `Cache-Control: max-age=60`. Compatível com qualquer leitor RSS/Atom.
