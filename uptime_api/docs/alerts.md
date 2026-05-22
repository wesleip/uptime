# Alertas e Notificações

O sistema de alertas notifica sobre mudanças de status e permite silenciar períodos planejados.

---

## Alert Center

A página **Alerts** (`/alerts`) exibe:

- **Alertas ativos** — incidentes em andamento (DOWN ou DEGRADED)
- **Alertas resolvidos** — histórico de incidentes encerrados
- **Silences ativos** — janelas de silêncio configuradas
- **Alert rules** — regras de disparo por serviço

---

## Regras de alerta (Alert Rules)

Cada serviço pode ter uma regra personalizada:

| Campo | Padrão | Descrição |
|-------|--------|-----------|
| Min consecutive failures | 3 | Falhas seguidas para disparar alerta |
| Notify on DOWN | true | Envia notificação quando serviço vai DOWN |
| Notify on DEGRADED | true | Envia notificação quando serviço fica DEGRADED |
| Notify on recovery | true | Envia notificação quando serviço volta ao UP |
| Enabled | true | Ativa/desativa a regra |

Se um serviço não tiver regra própria, aplica-se a regra global (Settings → Notifications).

---

## Canais de notificação

Configure em **Settings → Notifications**.

> **Restrição de segurança (canais webhook):** URLs de webhook devem usar `https://` e apontar para hosts públicos. IPs privados, loopback e o endpoint de metadata AWS (`169.254.169.254`) são bloqueados na validação.

### Generic Webhook

POST JSON ao URL configurado. Payload padrão:

```json
{
  "service_id": 42,
  "url": "https://api.exemplo.com",
  "status": "DOWN",
  "previous_status": "UP",
  "timestamp": "2026-05-17T19:00:00+00:00"
}
```

**Payload customizado:** Use o campo **Webhook payload template** com variáveis `{{service_id}}`, `{{url}}`, `{{status}}`, `{{previous_status}}`, `{{timestamp}}` para definir seu próprio JSON.

### Slack

Mensagem formatada via Incoming Webhook. Configure a URL global em Settings ou por serviço na aba **Advanced** do formulário de serviço (sobrescreve o global).

### Discord

Embed colorido via Discord Webhook. Verde para UP, amarelo para DEGRADED, vermelho para DOWN. Também pode ser sobrescrito por serviço.

### Microsoft Teams

MessageCard via Incoming Webhook do Teams. Cor do cartão reflete o status. Pode ser sobrescrito por serviço.

Para obter a URL: no Teams, canal → **Connectors** → **Incoming Webhook**.

### Telegram

Mensagem Markdown via Bot API (`sendMessage`). Configure em Settings:

| Campo | Descrição |
|-------|-----------|
| Telegram bot token | Token obtido via `@BotFather` |
| Telegram chat ID | ID do chat ou canal (ex.: `-100123456789`) |

### PagerDuty

Integração nativa com a **Events API v2**:

- `DOWN` / `DEGRADED` → `event_action: "trigger"` (severity: `critical` / `warning`)
- `UP` (recovery) → `event_action: "resolve"` com o mesmo `dedup_key`
- `dedup_key` = `uptime-service-{service_id}` — correlaciona trigger e resolve automaticamente

Configure o **Integration Key** (routing key) em Settings → Notifications → **PagerDuty routing key**.

### OpsGenie

Integração nativa com a **Alert API v2**:

- `DOWN` (P1) / `DEGRADED` (P3) → `POST /v2/alerts`
- `UP` (recovery) → `POST /v2/alerts/{alias}/close?identifierType=alias`
- `alias` = `uptime-service-{service_id}` — correlaciona criação e fechamento

Configure a **API Key** em Settings → Notifications → **OpsGenie API key**.

### Email

Texto simples a cada mudança de status e alerta de expiração de certificado SSL. Configure o endereço em Settings → **Notification email**.

Requer variáveis de ambiente no backend:

| Variável | Descrição |
|----------|-----------|
| `SMTP_HOST` | Endereço do servidor SMTP |
| `SMTP_PORT` | Porta do servidor SMTP (padrão: 587) |
| `SMTP_USER` | Usuário de autenticação SMTP |
| `SMTP_PASS` | Senha de autenticação SMTP |
| `SMTP_FROM` | Endereço remetente (padrão: `SMTP_USER`) |

---

## Políticas de escalonamento (Escalation Policies)

Quando um alerta não é reconhecido (ACK) dentro de um prazo, o sistema pode re-notificar automaticamente via canais adicionais.

Acesse **Escalation** no menu lateral (admin).

### Estrutura

Cada política contém:

| Campo | Descrição |
|-------|-----------|
| Nome | Identificação da política |
| Serviço | Aplica a um serviço específico ou a todos (global) |
| Habilitada | Ativa/desativa sem excluir |
| Steps | Lista de etapas de escalonamento |

Cada step define:

| Campo | Descrição |
|-------|-----------|
| Delay (minutos) | Minutos de espera após o step anterior (ou após a criação do alerta para o step 1) |
| Canal | `slack`, `discord`, `teams`, `telegram`, `email` ou `webhook` |
| Target | URL, e-mail ou chat ID. Deixe em branco para usar a configuração global do canal |

### Prioridade de política

Quando um novo alerta DOWN/DEGRADED é criado, o sistema busca:
1. Política habilitada para o serviço específico (com ao menos um step)
2. Política global (sem serviço vinculado) como fallback

### Escalonamento automático

O monitor loop verifica alertas ACTIVE com `next_escalation_at ≤ agora` a cada tick. Ao disparar um step:
1. Envia a notificação do canal/target configurado
2. Avança para o próximo step e recalcula `next_escalation_at`
3. Quando todos os steps são esgotados, o escalonamento para

O escalonamento é **interrompido** quando o alerta é reconhecido (ACK) ou resolvido (serviço volta ao UP).

---

## Silences (silenciamento)

Um silence suspende as notificações de um serviço por um período. O monitoramento continua, mas nenhum alerta é disparado.

Para criar um silence:
1. Acesse **Alerts → Silences**
2. Clique em **+ New Silence**
3. Escolha o serviço, data/hora de início e fim
4. Confirme

A aba Silences exibe:

- **Active silences** — silences atualmente em vigor
- **Silence History** — seção recolhível com silences expirados

---

## Janelas de manutenção

Diferem dos silences: durante a manutenção, o status do serviço é sobrescrito para `MAINTENANCE` e o monitoramento é pausado completamente. Suportam recorrência via RRULE iCal.

Configure em **Service Details → Maintenance**.

---

## Detecção de anomalia

Quando habilitada em Settings → Monitoring → **Anomaly detection**, o sistema marca automaticamente um serviço como `DEGRADED` se a latência atual for mais de **3× a mediana** das últimas 100 verificações, independentemente dos thresholds fixos configurados.
