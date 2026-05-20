# Configurações

A página **Settings** (`/settings`) está disponível para todos os usuários autenticados. As seções de Monitoring e Notifications exigem role **admin** para salvar.

---

## Aparência

| Campo | Descrição |
|-------|-----------|
| Dark mode | Alterna entre tema claro e escuro |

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
| Blackout mode | false | Suspende a criação de alertas e o envio de todas as notificações (webhooks, Slack, Discord, e-mail). As verificações continuam rodando e o status dos serviços continua sendo atualizado normalmente. Quando ativo, um banner vermelho de aviso é exibido no topo da UI |

### Sobrescritas por serviço

Serviços com configurações individuais ignoram os valores globais. O aviso de sobrescritas aparece em Settings quando há serviços nessa condição. Use **"Apply global settings to all services"** para remover todas as sobrescritas.

---

## Notifications (admin)

### Webhook URL

URL que recebe um POST JSON a cada mudança de status. O payload padrão contém `service_id`, `url`, `status`, `previous_status` e `timestamp`.

> **Restrição de segurança:** todas as URLs de webhook (genérico, Slack e Discord) devem usar `https://` e apontar para um host público. URLs que resolvam para IPs privados ou reservados (`127.x`, `10.x`, `172.16–31.x`, `192.168.x`, `169.254.x`, AWS metadata etc.) são rejeitadas com `422` na validação.

### Webhook payload template

Substitui o payload padrão por um JSON customizado com variáveis:

| Variável | Valor |
|----------|-------|
| `{{service_id}}` | ID numérico do serviço |
| `{{url}}` | URL/host do serviço |
| `{{status}}` | Novo status (UP/DEGRADED/DOWN) |
| `{{previous_status}}` | Status anterior |
| `{{timestamp}}` | Timestamp ISO 8601 em UTC |

Exemplo de template para PagerDuty:
```json
{
  "routing_key": "sua-chave-pagerduty",
  "event_action": "trigger",
  "payload": {
    "summary": "{{url}} is {{status}}",
    "source": "uptime-monitor",
    "severity": "critical",
    "custom_details": {
      "service_id": "{{service_id}}",
      "previous_status": "{{previous_status}}",
      "timestamp": "{{timestamp}}"
    }
  }
}
```

### Slack / Discord

URLs de Incoming Webhook globais. Podem ser sobrescritos por serviço na aba Advanced do formulário de serviço.

### Email

Um único endereço de e-mail que recebe mensagens em texto simples a cada mudança de status e a cada alerta de expiração de SSL.

Para habilitar o envio de e-mails, defina as seguintes variáveis de ambiente no arquivo `.env`:

| Variável | Padrão | Descrição |
|----------|--------|-----------|
| `SMTP_HOST` | — | Hostname do servidor SMTP. Se não definido, o envio é silenciosamente ignorado |
| `SMTP_PORT` | `587` | Porta do servidor SMTP |
| `SMTP_USER` | — | Usuário de autenticação SMTP |
| `SMTP_PASS` | — | Senha de autenticação SMTP |
| `SMTP_FROM` | valor de `SMTP_USER` | Endereço remetente (From). Se omitido, usa `SMTP_USER` |

O campo **Notification email** em Settings armazena o destinatário. Deixá-lo em branco desativa o envio mesmo que as variáveis SMTP estejam configuradas.

### Toggles de notificação

| Toggle | Descrição |
|--------|-----------|
| Alert on DOWN | Notifica quando serviço vai DOWN |
| Alert on DEGRADED | Notifica quando serviço fica DEGRADED |
| Alert on recovery | Notifica quando serviço volta ao UP |

---

## Danger Zone (admin)

| Ação | Efeito |
|------|--------|
| Clear check history | Remove todos os checks e eventos do banco (irreversível) |
| Apply global settings to all services | Remove sobrescritas individuais de todos os serviços |

> **Variáveis de ambiente sensíveis:** as credenciais SMTP são configuradas exclusivamente via `.env` e nunca são expostas pela API ou pela UI.

---

## Variáveis de ambiente (backend)

Todas as variáveis são lidas de `uptime_api/.env` (copie de `.env.example`).

| Variável | Padrão | Obrigatória | Descrição |
|----------|--------|:-----------:|-----------|
| `DATABASE_URL` | `postgresql+asyncpg://uptime:uptime@localhost:5432/uptime` | sim | URL de conexão com o PostgreSQL |
| `SECRET_KEY` | — | **sim** | Chave de assinatura JWT. Mínimo 32 caracteres. A aplicação recusa iniciar se ausente, muito curta ou igual a um valor padrão conhecido |
| `ACCESS_TOKEN_EXPIRE_MINUTES` | `480` | não | TTL do token JWT (8 horas) |
| `ALLOWED_ORIGINS` | `http://localhost:5173` | não | Origens CORS permitidas, separadas por vírgula |
| `COOKIE_INSECURE` | `false` | não | Defina `true` **apenas em desenvolvimento local** para enviar o cookie via HTTP. Em produção o cookie sempre exige HTTPS |
| `SEED_ADMIN` | `false` | não | Cria um admin padrão na primeira inicialização |
| `SMTP_HOST` | — | não | Hostname SMTP. Se vazio, e-mails são silenciosamente ignorados |
| `SMTP_PORT` | `587` | não | Porta SMTP |
| `SMTP_USER` | — | não | Usuário SMTP |
| `SMTP_PASS` | — | não | Senha SMTP |
| `SMTP_FROM` | valor de `SMTP_USER` | não | Endereço remetente |
