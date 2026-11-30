# Configurações

A página **Settings** (`/settings`) está disponível para todos os usuários autenticados. As seções de Monitoring e Notifications exigem role **admin** para salvar.

---

## Aparência

| Campo | Descrição |
|-------|-----------|
| Dark mode | Alterna entre tema claro e escuro |

A logo, o nome e a cor do produto são configurados fora da aplicação, em
`frontend/public/brand/config.json` — veja [Marca e aparência](branding.md).

---

## Senha

Altere sua própria senha. Requer a senha atual para confirmação. Mínimo de 8 caracteres.

---

## API Keys

Gerencie suas chaves de autenticação para automação. Ver [API Keys](api-keys.md).

---

## Monitoring (admin)

Parâmetros globais de verificação aplicados a todos os serviços que não possuem sobrescritas individuais.

| Campo | Padrão | Descrição |
|-------|--------|-----------|
| Check interval | 10 s | Com que frequência cada serviço é verificado |
| Request timeout | 5 s | Tempo máximo de espera por resposta |
| Max retries | 3 | Tentativas antes de incrementar failure_count |
| Check history retention | 90 dias | Checks mais antigos que isso são deletados. 0 = manter sempre |
| UP threshold | 200 ms | Latência máxima para status UP |
| DEGRADED threshold | 800 ms | Latência máxima para status DEGRADED (acima → DOWN) |
| Anomaly detection | false | Marca DEGRADED se latência > 3× mediana dos últimos 100 checks |
| Blackout mode | false | Suspende a criação de alertas e o envio de todas as notificações. As verificações continuam e o status dos serviços continua sendo atualizado. Quando ativo, um banner de aviso é exibido no topo da UI |

### Sobrescritas por serviço

Serviços com configurações individuais ignoram os valores globais. O aviso de sobrescritas aparece em Settings quando há serviços nessa condição. Use **"Apply global settings to all services"** para remover todas as sobrescritas.

---

## Notifications (admin)

### Webhook URL

URL que recebe um POST JSON a cada mudança de status. Payload padrão: `service_id`, `url`, `status`, `previous_status`, `timestamp`.

> **Restrição de segurança:** todas as URLs de webhook devem usar `https://` e apontar para um host público. IPs privados, loopback e metadata AWS são rejeitados com `422`.

### Webhook payload template

Substitui o payload padrão por um JSON customizado com variáveis:

| Variável | Valor |
|----------|-------|
| `{{service_id}}` | ID numérico do serviço |
| `{{url}}` | URL/host do serviço |
| `{{status}}` | Novo status (UP/DEGRADED/DOWN) |
| `{{previous_status}}` | Status anterior |
| `{{timestamp}}` | Timestamp ISO 8601 em UTC |

### Slack / Discord / Microsoft Teams

URLs de Incoming Webhook globais. Podem ser sobrescritos por serviço na aba **Advanced** do formulário de serviço.

- **Slack** — `https://hooks.slack.com/services/...`
- **Discord** — `https://discord.com/api/webhooks/...`
- **Teams** — URL do Incoming Webhook do canal (Connectors → Incoming Webhook)

### PagerDuty

Configure a **Integration Key** (routing key) da Events API v2. O sistema cria um incidente PagerDuty ao detectar DOWN/DEGRADED e o resolve automaticamente quando o serviço se recupera.

`dedup_key` usado: `uptime-service-{service_id}` — garante correlação entre trigger e resolve.

### OpsGenie

Configure a **API Key** da OpsGenie. O sistema cria um alerta ao detectar DOWN (P1) / DEGRADED (P3) e o fecha automaticamente na recuperação.

`alias` usado: `uptime-service-{service_id}`.

### Telegram

| Campo | Descrição |
|-------|-----------|
| Bot token | Token obtido via `@BotFather` |
| Chat ID | ID do chat ou canal (ex.: `-100123456789`) |

### Email

Um único endereço que recebe notificações em texto simples a cada mudança de status e alerta de expiração SSL.

Para habilitar o envio de e-mails, defina as variáveis de ambiente no `.env`:

| Variável | Padrão | Descrição |
|----------|--------|-----------|
| `SMTP_HOST` | — | Hostname SMTP. Se vazio, e-mails são silenciosamente ignorados |
| `SMTP_PORT` | `587` | Porta SMTP |
| `SMTP_USER` | — | Usuário de autenticação |
| `SMTP_PASS` | — | Senha de autenticação |
| `SMTP_FROM` | `SMTP_USER` | Endereço remetente |

### Toggles de notificação

| Toggle | Descrição |
|--------|-----------|
| Alert on DOWN | Notifica quando serviço vai DOWN |
| Alert on DEGRADED | Notifica quando serviço fica DEGRADED |
| Alert on recovery | Notifica quando serviço volta ao UP |
| Weekly email report | Toda segunda-feira: resumo dos últimos 7 dias com uptime %, incidentes e violações de SLA, enviado para o *Notification email* |
| Screenshot on failure | Captura um screenshot Playwright (headless Chromium) quando um serviço HTTP vai DOWN. Requer `playwright` + `chromium` instalados no container da API. Screenshots ficam em `SCREENSHOT_DIR` (padrão `/app/screenshots`), máximo `SCREENSHOT_KEEP_MAX` (padrão 5) por serviço. Disponível em `GET /api/v1/services/{id}/screenshot/latest`. |

---

## Danger Zone (admin)

| Ação | Efeito |
|------|--------|
| Clear check history | Remove todos os checks e eventos do banco (irreversível) |
| Apply global settings to all services | Remove sobrescritas individuais de todos os serviços |

---

## Variáveis de ambiente (backend)

Todas as variáveis são lidas de `uptime_api/.env` (copie de `.env.example`).

| Variável | Padrão | Obrigatória | Descrição |
|----------|--------|:-----------:|-----------|
| `DATABASE_URL` | `postgresql+asyncpg://uptime:uptime@localhost:5432/uptime` | sim | URL PostgreSQL |
| `SECRET_KEY` | — | **sim** | Chave JWT. Mínimo 32 caracteres. A aplicação recusa iniciar se ausente, muito curta ou igual a um valor padrão conhecido |
| `ACCESS_TOKEN_EXPIRE_MINUTES` | `480` | não | TTL do token JWT (8 horas) |
| `ALLOWED_ORIGINS` | `http://localhost:5173` | não | Origens CORS, separadas por vírgula |
| `COOKIE_INSECURE` | `false` | não | Defina `true` **apenas em dev local** para enviar cookie via HTTP |
| `SEED_ADMIN` | `false` | não | Cria um admin padrão na primeira inicialização |
| `SMTP_HOST` | — | não | Hostname SMTP |
| `SMTP_PORT` | `587` | não | Porta SMTP |
| `SMTP_USER` | — | não | Usuário SMTP |
| `SMTP_PASS` | — | não | Senha SMTP |
| `SMTP_FROM` | `SMTP_USER` | não | Endereço remetente |
| `SCREENSHOT_DIR` | `/app/screenshots` | não | Diretório onde os screenshots são salvos |
| `SCREENSHOT_KEEP_MAX` | `5` | não | Número máximo de screenshots retidos por serviço |
