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

> **Restrição de segurança (todos os canais webhook):** URLs de webhook devem usar `https://` e apontar para hosts públicos. IPs privados, loopback e o endpoint de metadata AWS (`169.254.169.254`) são bloqueados na validação.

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

### Email

Envia um e-mail em texto simples a cada mudança de status e a cada alerta de expiração de certificado SSL. Configure o endereço de destino no campo **Notification email** em Settings → Notifications.

Requer as seguintes variáveis de ambiente no backend:

| Variável | Descrição |
|----------|-----------|
| `SMTP_HOST` | Endereço do servidor SMTP |
| `SMTP_PORT` | Porta do servidor SMTP |
| `SMTP_USER` | Usuário/login de autenticação SMTP |
| `SMTP_PASS` | Senha de autenticação SMTP |

---

## Silences (silenciamento)

Um silence suspende as notificações de um serviço por um período. O monitoramento continua, mas nenhum alerta é disparado.

Para criar um silence:
1. Acesse **Alerts → Silences**
2. Clique em **+ New Silence**
3. Escolha o serviço, data/hora de início e fim
4. Confirme

A aba **Silences** exibe duas seções distintas:

- **Active silences** — silences atualmente em vigor, exibidos no topo com um badge indicando a quantidade.
- **Silence History** — seção recolhível com os silences expirados, também com badge de contagem. Clique no cabeçalho da seção para expandir ou recolher. Silences expirados são exibidos com opacidade reduzida.

> O antigo checkbox "Active only" foi removido. A separação entre silences ativos e histórico agora é feita pelas duas seções descritas acima.

---

## Janelas de manutenção

Janelas de manutenção diferem dos silences: durante a manutenção, o status do serviço é sobrescrito para `MAINTENANCE` e o monitoramento é pausado completamente.

Configure em **Service Details → Maintenance**.

---

## Detecção de anomalia

Quando habilitada em Settings → Monitoring → **Anomaly detection**, o sistema marca automaticamente um serviço como `DEGRADED` se a latência atual for mais de **3× a mediana** das últimas 100 verificações, independentemente dos thresholds fixos configurados.

Útil para detectar degradações graduais que ainda estão dentro dos limites absolutos configurados.
