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

Se um serviço não tiver regra própria, aplica-se a regra global (configuração em Settings → Notifications).

---

## Canais de notificação

Configure em **Settings → Notifications**:

### Generic Webhook

Envia um POST com payload JSON ao URL configurado. O payload padrão é:

```json
{
  "service_id": 42,
  "url": "https://api.exemplo.com",
  "status": "DOWN",
  "previous_status": "UP",
  "timestamp": "2026-05-17T19:00:00+00:00"
}
```

**Payload customizado**: Use o campo **Webhook payload template** com variáveis `{{service_id}}`, `{{url}}`, `{{status}}`, `{{previous_status}}`, `{{timestamp}}` para definir seu próprio JSON.

### Slack

Envia uma mensagem formatada via Incoming Webhook. Configure a URL global em Settings ou por serviço na aba Advanced do formulário de serviço.

### Discord

Envia um embed colorido via Discord Webhook. Verde para UP, amarelo para DEGRADED, vermelho para DOWN.

---

## Silences (silenciamento)

Um silence suspende as notificações de um serviço por um período. O monitoramento continua, mas nenhum alerta é disparado.

Para criar um silence:
1. Acesse **Alerts → Silences**
2. Clique em **+ New Silence**
3. Escolha o serviço, data/hora de início e fim
4. Confirme

Silences expirados são automaticamente ignorados.

---

## Janelas de manutenção

Janelas de manutenção diferem dos silences: durante a manutenção, o status do serviço é sobrescrito para `MAINTENANCE` e o monitoramento é pausado completamente.

Configure em **Service Details → Maintenance**.

---

## Detecção de anomalia

Quando habilitada em Settings → Monitoring → **Anomaly detection**, o sistema marca automaticamente um serviço como `DEGRADED` se a latência atual for mais de **3× a mediana** das últimas 100 verificações, independentemente dos thresholds fixos configurados.

Útil para detectar degradações graduais que ainda estão dentro dos limites absolutos configurados.
