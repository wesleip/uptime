# Serviços

A página **Services** (`/list-services`) é o centro operacional do sistema. Exibe todos os serviços monitorados com status em tempo real, latência e histórico.

---

## Criar um serviço

1. Clique em **+ Add Service**
2. Preencha os campos obrigatórios:
   - **Name** — nome descritivo
   - **URL / Host** — endereço a monitorar
   - **Monitor type** — HTTP, TCP, Ping, DNS ou WebSocket
3. Configure opções avançadas conforme necessário
4. Clique em **Save**

---

## Tipos de monitoramento

### HTTP / HTTPS

Realiza uma requisição HTTP ao endpoint configurado.

| Campo | Descrição |
|-------|-----------|
| Method | GET, POST, PUT, DELETE, HEAD |
| Expected status codes | Lista de códigos HTTP aceitos como sucesso (ex.: `[200, 201]`). Vazio = qualquer 2xx |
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
| DNS record type | A, AAAA, CNAME, MX, TXT |
| Expected IP/value | Valor esperado na resposta |

### WebSocket

Conecta ao endpoint WS/WSS e mede a latência de handshake.

---

## Thresholds de latência

Cada serviço herda os thresholds globais mas pode ter sobrescritas individuais:

| Campo | Padrão | Significado |
|-------|--------|-------------|
| UP latency | 200 ms | Abaixo disso → UP |
| DEGRADED latency | 800 ms | Acima do UP e abaixo disso → DEGRADED |
| — | — | Acima do DEGRADED → DOWN |

Configure thresholds individuais na aba **Advanced** do formulário de serviço.

---

## Parâmetros de verificação

| Campo | Padrão global | Descrição |
|-------|---------------|-----------|
| Check interval | 10 s | Frequência de verificação |
| Timeout | 5 s | Timeout por tentativa |
| Max retries | 3 | Tentativas antes de marcar falha |

Serviços com sobrescritas individuais são sinalizados em Settings → Monitoring.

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

### Dependências

Um serviço pode declarar `depends_on` para outro. Se o serviço pai cair, os dependentes são marcados como **AFFECTED**.

---

## Importação em massa

Clique em **Import** (ao lado de Groups no header) para abrir o modal de importação.

Formatos suportados:

### CSV

```csv
name,url,monitor_type,tags,sla_target,priority,tcp_port,notes
My API,https://api.example.com,HTTP,"api,prod",99.9,high,,
DB Server,db.internal,TCP,,,,5432,Primary database
```

Colunas obrigatórias: `name`, `url`. Demais são opcionais.

### JSON

```json
[
  { "name": "My API", "url": "https://api.example.com", "monitor_type": "HTTP", "tags": ["api"], "sla_target": 99.9, "priority": "high" },
  { "name": "DB Server", "url": "db.internal", "monitor_type": "TCP", "tcp_port": 5432 }
]
```

O modal exibe um preview antes de confirmar. Após a importação, erros por linha (se houver) são listados.

**Endpoint**: `POST /api/v1/services/import` — aceita `{ "services": [...] }` e retorna `{ "created": N, "errors": [...] }`.

> **Rate limit:** 10 req/min por IP (requer admin).

---

## Grupos

Serviços podem ser organizados em grupos para filtragem visual no Dashboard. Grupos são gerenciados em **Settings → Groups** (admin).

---

## Prioridade

Cada serviço possui um campo `priority` que indica sua criticidade operacional. A prioridade influencia a ordenação da lista e a aparência visual dos cards.

| Nível | Valor | Borda do card | Badge |
|-------|-------|---------------|-------|
| Crítico | `critical` | Vermelho | "Critical" (vermelho) |
| Alto | `high` | Âmbar | "High" (âmbar) |
| Médio | `medium` | Neutro (padrão) | — |
| Baixo | `low` | Neutro (padrão) | — |

O valor padrão é `medium`.

**Ordenação**: a lista de serviços é sempre exibida na ordem `critical → high → medium → low`. Dentro do mesmo nível de prioridade, a ordenação segue o critério secundário existente.

**Configuração**: a prioridade é definida por um seletor de quatro botões presente no modal de criação/edição de serviço, junto aos demais campos (nome, URL, tags etc.).

---

## SSL e domínio

Para serviços HTTPS, o sistema verifica automaticamente:
- **SSL expiry**: quantos dias até o vencimento do certificado
- **Domain expiry**: quantos dias até o vencimento do domínio (WHOIS)

Alertas SSL são disparados quando `ssl_alert_threshold` dias restantes (padrão: 30 dias por serviço).
