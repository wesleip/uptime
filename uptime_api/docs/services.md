# Serviços

A página **Services** (`/list-services`) é o centro operacional do sistema. Exibe todos os serviços monitorados com status em tempo real, latência e histórico.

---

## Criar um serviço

1. Clique em **+ Add Service**
2. Selecione o **Monitor type**
3. Preencha os campos obrigatórios (nome, URL/host — exceto Heartbeat)
4. Configure opções avançadas conforme necessário
5. Clique em **Save**

---

## Tipos de monitoramento

### HTTP / HTTPS

Realiza uma requisição HTTP ao endpoint configurado.

| Campo | Descrição |
|-------|-----------|
| Method | GET, POST, PUT, DELETE, HEAD |
| Expected status codes | Lista de códigos aceitos como sucesso (ex.: `[200, 201]`). Vazio = qualquer 2xx |
| Keyword | Texto obrigatório no body da resposta |
| Request headers | Headers adicionais (JSON) |
| Request body | Body para métodos POST/PUT |

### TCP

Verifica se uma porta TCP está aberta.

| Campo | Descrição |
|-------|-----------|
| URL/Host | Hostname ou IP |
| TCP port | Porta a verificar |

### Ping (ICMP)

Envia pacotes ICMP e mede RTT. Requer que o backend tenha acesso ao comando `ping`.

### DNS

Resolve um registro DNS e compara com o valor esperado.

| Campo | Descrição |
|-------|-----------|
| DNS record type | A, AAAA |
| Expected IP | Valor esperado na resposta (opcional — deixe em branco para checar apenas a resolução) |

### WebSocket

Conecta ao endpoint WS/WSS e mede a latência de handshake.

### Heartbeat

Monitoramento passivo para cron jobs, backups, ETLs e scripts noturnos — sem necessidade de acesso externo ao servidor.

**Como funciona:**

1. Crie um serviço com tipo **Heartbeat**
2. Uma URL única (token) é gerada automaticamente e exibida em Service Details
3. Configure seu job para fazer `POST` a essa URL a cada execução bem-sucedida
4. Se nenhum ping chegar dentro do **check interval**, o serviço vai **DOWN** e os alertas são disparados normalmente

**Ping URL:**
```
POST /api/v1/public/heartbeat/{token}
```

Retorna `{"ok": true, "service": "...", "status": "UP"}`. Não requer autenticação.

**Exemplo de uso (cron bash):**
```bash
# Executar backup e sinalizar sucesso
/usr/local/bin/backup.sh && \
  curl -s -X POST https://uptime.suaempresa.com/api/v1/public/heartbeat/SEU_TOKEN
```

> O token é exibido em Service Details → card "Heartbeat URL" com botão **Copy**.
> O campo **Last ping** mostra a data/hora do último ping recebido.

---

## Thresholds de latência

Cada serviço herda os thresholds globais mas pode ter sobrescritas individuais:

| Campo | Padrão | Significado |
|-------|--------|-------------|
| UP latency | 200 ms | Abaixo disso → UP |
| DEGRADED latency | 800 ms | Entre UP e DEGRADED → DEGRADED |
| — | — | Acima do DEGRADED → DOWN |

Configure thresholds individuais na aba **Advanced** do formulário de serviço.

---

## Parâmetros de verificação

| Campo | Padrão global | Descrição |
|-------|---------------|-----------|
| Check interval | 10 s | Frequência de verificação (para Heartbeat: prazo máximo entre pings) |
| Timeout | 5 s | Timeout por tentativa |
| Max retries | 3 | Tentativas antes de marcar falha |

---

## Janelas de manutenção

Agende downtime planejado para suprimir alertas durante intervenções.

### Criar uma janela

Em Service Details → **Maintenance Windows** → **+ Schedule**:

| Campo | Descrição |
|-------|-----------|
| Title | Nome da janela (ex.: "Upgrade de banco") |
| Start / End | Data e hora de início e fim |
| Description | Contexto opcional |
| Recurrence | Frequência de repetição (veja abaixo) |

### Recorrência

Janelas de manutenção podem ser configuradas como **recorrentes** usando regras iCal RRULE:

| Preset | Regra gerada |
|--------|-------------|
| None | Janela única |
| Daily | `FREQ=DAILY` |
| Weekly (same day) | `FREQ=WEEKLY` |
| Monthly (same date) | `FREQ=MONTHLY` |
| Yearly (same date) | `FREQ=YEARLY` |

**Comportamento:** quando uma janela recorrente expira, o monitor loop gera automaticamente a próxima ocorrência (mesma duração, mesma regra) dentro de 5 minutos após o término. A janela expirada perde a regra (não é reprocessada). Janelas recorrentes exibem o badge **recurring** em Service Details.

---

## Ações disponíveis

### Pausar / Retomar

Suspende o monitoramento do serviço sem excluí-lo. O status fica congelado.

### Clonar serviço

O botão **Clone** em Service Details cria uma cópia do serviço com todas as configurações (tipo de monitor, thresholds, webhooks, tags, prioridade etc.). O nome recebe o sufixo `(copy)` e o clone é criado com status neutro, pronto para ser editado.

### Detalhes do serviço

A página de detalhes (`/service-details/:id`) exibe:
- Status atual e latência
- Gráfico de latência (últimas 100 verificações)
- Histórico de eventos (mudanças de status)
- Serviços dos quais este depende e serviços que dependem dele
- Configuração SSL e validade do domínio
- Janelas de manutenção e incidentes
- URL de heartbeat (para serviços do tipo Heartbeat)

### Dependências

Um serviço pode declarar `depends_on` para outro. Se o serviço pai cair, os dependentes são marcados como **AFFECTED**. Dependências circulares são rejeitadas na criação/edição.

---

## Importação em massa

Clique em **Import** para abrir o modal de importação.

Formatos suportados:

### CSV

```csv
name,url,monitor_type,tags,sla_target,priority,tcp_port,notes
My API,https://api.example.com,HTTP,"api,prod",99.9,high,,
DB Server,db.internal,TCP,,,,5432,Primary database
```

Colunas obrigatórias: `name`. Para Heartbeat, `url` pode ser omitida.

### JSON

```json
[
  { "name": "My API", "url": "https://api.example.com", "monitor_type": "HTTP", "tags": ["api"], "sla_target": 99.9, "priority": "high" },
  { "name": "DB Server", "url": "db.internal", "monitor_type": "TCP", "tcp_port": 5432 },
  { "name": "Backup job", "monitor_type": "HEARTBEAT" }
]
```

> **Rate limit:** `POST /api/v1/services/import` — 10 req/min por IP (requer admin).

---

## Grupos

Serviços podem ser organizados em grupos para filtragem visual no Dashboard. Grupos são gerenciados em **Settings → Groups** (admin).

---

## Prioridade

| Nível | Valor | Borda do card | Badge |
|-------|-------|---------------|-------|
| Crítico | `critical` | Vermelho | "Critical" (vermelho) |
| Alto | `high` | Âmbar | "High" (âmbar) |
| Médio | `medium` | Neutro (padrão) | — |
| Baixo | `low` | Neutro (padrão) | — |

A lista é sempre ordenada `critical → high → medium → low`.

---

## SSL e domínio

Para serviços HTTPS, o sistema verifica automaticamente:
- **SSL expiry**: quantos dias até o vencimento do certificado
- **Domain expiry**: quantos dias até o vencimento do domínio (WHOIS)

Alertas SSL são disparados quando restam `ssl_alert_threshold` dias (padrão: 30 por serviço).
