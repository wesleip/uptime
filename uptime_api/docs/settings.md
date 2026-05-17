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

### Sobrescritas por serviço

Serviços com configurações individuais ignoram os valores globais. O aviso de sobrescritas aparece em Settings quando há serviços nessa condição. Use **"Apply global settings to all services"** para remover todas as sobrescritas.

---

## Notifications (admin)

### Webhook URL

URL que recebe um POST JSON a cada mudança de status. O payload padrão contém `service_id`, `url`, `status`, `previous_status` e `timestamp`.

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
