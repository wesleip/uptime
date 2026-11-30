# Marca e aparência

O Uptime Monitor é neutro: qualquer pessoa pode publicar sua própria marca sem
forkar o projeto. Acustomização é feita por um arquivo de configuração estático,
servido pelo frontend — sem rebuild da imagem e sem migração de banco.

---

## Onde fica a configuração

```
frontend/public/brand/config.json
```

Esse arquivo é servido em `/brand/config.json`. Em desenvolvimento, o Vite o
entrega diretamente; em produção, o nginx serve o diretório `/brand/` a partir
da imagem. O `docker-compose.yml` monta `./frontend/public/brand` sobre
`/usr/share/nginx/html/brand`, então **editar o arquivo e recarregar a página
é suficiente** — não é preciso rebuild.

---

## Campos

| Campo | Padrão | Descrição |
|-------|--------|-----------|
| `name` | `Uptime Monitor` | Nome do produto exibido na interface e no título da aba |
| `primaryColor` | `#6366F1` | Cor de destaque. As variantes `dark` e `light` são derivadas automaticamente |
| `logo` | *(vazio)* | Caminho do logo completo (horizontal). Vazio = marca padrão embutida |
| `logoDark` | *(vazio)* | Caminho do logo para o modo escuro. Vazio = usa `logo` nos dois temas |
| `icon` | *(vazio)* | Caminho do ícone quadrado (favicon). Vazio = ícone padrão |

Caminhos podem ser relativos (resolvidos em `/brand/`) ou absolutos:

```json
{
  "name": "Meu Monitor",
  "primaryColor": "#0F766E",
  "logo": "logo.svg",
  "logoDark": "logo-dark.svg",
  "icon": "icon.svg"
}
```

Coloque os arquivos de imagem no mesmo diretório `frontend/public/brand/`.

Em implantações Kubernetes (ou qualquer outro servidor), monte um volume com
esses mesmos arquivos sobre `/usr/share/nginx/html/brand` no container do
frontend. A imagem já traz um `config.json` com os valores padrão do projeto,
então sem volume a aplicação funciona com a marca padrão.

---

## Marca padrão

Sem `logo` e sem `icon` configurados, a interface usa o símbolo embutido no
frontend: um quadrado arredondado na cor primária com um traço de pulso de
uptime. Ele acompanha a `primaryColor` em tempo real, então mudar a cor já
muda o símbolo.

---

## O que a marca não cobre

- **Páginas de status públicas** têm marca própria, por página (`logo_url` e
  `primary_color` em **Status Pages**). Elas não herdam a marca global.
- **Cores de estado** (`success`, `warning`, `error`) são fixas por serem
  semânticas — não devem ser confundidas com a cor da marca.

---

## Onde a cor é aplicada

`primaryColor` sobrescreve `--color-primary`, `--color-primary-dark` e
`--color-primary-light` no `:root` em runtime. Todo o frontend usa as classes
Tailwind `bg-primary`, `text-primary` e `ring-primary`, então a troca é
automática e imediata.

Cores fixas fora do sistema de tema (por exemplo, a paleta de grupos em
`frontend/src/utils/groupColor.ts`) são independentes e permanecem como estão.
