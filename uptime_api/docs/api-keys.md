# API Keys

API Keys permitem autenticar requisições à API REST sem usar o cookie de sessão JWT — ideal para scripts, CI/CD e automações.

---

## Criar uma API Key

1. Acesse **Settings → API Keys**
2. Informe um nome descritivo (ex.: `CI pipeline`, `script-monitoramento`)
3. Clique em **Create key**
4. **Copie a chave imediatamente** — ela não será exibida novamente

A chave tem o formato `upk_` seguido de 64 caracteres hexadecimais:

```
upk_a3f8c2e1d4b7...
```

---

## Usar uma API Key

Inclua a chave no header `Authorization` de qualquer requisição:

```bash
curl https://seu-uptime.com/api/v1/services/ \
  -H "Authorization: Bearer upk_<sua-chave>"
```

```python
import requests

headers = {"Authorization": "Bearer upk_<sua-chave>"}
r = requests.get("https://seu-uptime.com/api/v1/services/", headers=headers)
```

```javascript
const res = await fetch("/api/v1/services/", {
  headers: { Authorization: "Bearer upk_<sua-chave>" }
});
```

---

## Permissões

A API Key herda as permissões do usuário que a criou:

- Usuário **admin** → acesso a todos os endpoints
- Usuário **comum** → acesso apenas a endpoints que não exigem admin

---

## Revogar uma chave

1. Acesse **Settings → API Keys**
2. Clique em **Revoke** ao lado da chave desejada

A chave é imediatamente invalidada. Requisições com essa chave receberão `401 Unauthorized`.

---

## Segurança

- As chaves são armazenadas apenas como hash SHA-256 — não é possível recuperar o valor original
- Não compartilhe chaves entre ambientes (crie uma por serviço/pipeline)
- Prefira definir uma data de expiração para chaves de curta duração (campo `expires_at` disponível via API)
- Em caso de vazamento, revogue imediatamente e crie uma nova

---

## Via API

```bash
# Listar chaves
GET /api/v1/api-keys/

# Criar chave
POST /api/v1/api-keys/
Content-Type: application/json
{"name": "minha-chave", "expires_at": null}

# Revogar chave
DELETE /api/v1/api-keys/{id}
```
