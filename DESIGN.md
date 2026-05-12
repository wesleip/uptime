# DESIGN.md

## Objetivo

Este arquivo define os padrões visuais, arquiteturais, comportamentais e de experiência do usuário do projeto.

Todo código gerado pelo agent deve seguir estas diretrizes para manter:

- Consistência visual
- Padronização da arquitetura
- Qualidade do código
- Identidade visual do produto
- Boa experiência do usuário

O agent NÃO deve criar novos padrões sem antes reutilizar os já existentes.

---

# Stack Oficial do Projeto

## Backend

- FastAPI
- Python 3.12+
- Pydantic
- SQLAlchemy
- JWT Authentication

## Frontend

- React
- Vite
- Tailwind CSS
- React Router
- Axios

## UI

- Tailwind CSS
---

# Filosofia de Design

A interface deve ser:

- Moderna
- Minimalista
- Limpa
- Responsiva
- Intuitiva
- Rápida
- Elegante
- Consistente

O design deve priorizar:

1. Clareza
2. Simplicidade
3. Hierarquia visual
4. Legibilidade
5. Espaçamento consistente
6. UX intuitiva
7. Feedback visual

---

# Regras Gerais do Agent

O agent deve:

- Reutilizar componentes existentes
- Reutilizar cores e estilos
- Seguir o padrão visual já implementado
- Seguir a arquitetura já existente
- Manter consistência entre páginas
- Criar componentes reutilizáveis
- Evitar duplicação de código
- Priorizar responsividade
- Priorizar acessibilidade

---

# NÃO FAZER

O agent NÃO deve:

- Misturar bibliotecas CSS
- Usar Bootstrap
- Usar Material UI
- Usar Chakra UI
- Criar estilos inline desnecessários
- Criar componentes sem reutilização
- Usar múltiplos padrões visuais
- Adicionar animações exageradas
- Quebrar responsividade
- Criar páginas inconsistentes
- Alterar identidade visual existente

---
---

# Tailwind CSS

## Regras

- Utilizar utilitários do Tailwind sempre que possível
- Evitar CSS customizado desnecessário
- Evitar arquivos CSS grandes
- Priorizar composição de classes
- Utilizar design system consistente

---

## Regras

- Utilizar apenas a fonte padrão
- Evitar múltiplas famílias tipográficas
- Priorizar legibilidade
- Manter consistência de pesos

---

# Hierarquia Tipográfica

## Titles

```txt
font-bold
```

## Subtitles

```txt
font-semibold
```

## Body

```txt
font-normal
```

---

# Espaçamento

Nunca utilizar espaçamentos aleatórios.

---

# Sombras

## Padrão

Evitar sombras exageradas.

---

# Responsividade

## Mobile First

Todo layout deve ser desenvolvido utilizando abordagem mobile first.


# Componentes

## Botões

### Regras

- Altura consistente
- Hover suave
- Feedback visual
- Estados:
  - hover
  - active
  - disabled
  - loading


# Cards

## Regras

- Fundo sólido
- Espaçamento consistente
- Bordas suaves
- Estrutura limpa
- Não poluir visualmente

---

# Inputs

## Regras

- Labels obrigatórias
- Focus visível
- Estados de erro
- Boa acessibilidade

---

# Navbar

## Regras

- Minimalista
- Responsiva
- Altura consistente
- Ícones alinhados
- Navegação clara

---

# Sidebar

## Regras

- Ícones consistentes
- Estado ativo destacado
- Hover suave
- Estrutura limpa

---

# Tabelas

## Regras

- Responsivas
- Boa legibilidade
- Hover nas linhas
- Cabeçalho destacado

---

# Feedback Visual

Sempre fornecer feedback ao usuário.

## Exemplos

- Skeleton
- Spinner
- Toast
- Loading state
- Success message
- Error message

---

# Estados Visuais

## Hover

Todo elemento interativo deve possuir hover.

## Active

Estado ativo deve ser claramente identificável.

## Disabled

Elemento desabilitado deve parecer desabilitado.

---

# Animações

## Regras

- Curtas
- Suaves
- Discretas

Evitar animações exageradas.

---

# UX

## Navegação

- Clara
- Simples
- Intuitiva

## Formulários

- Objetivos
- Com validação visual
- Fácil entendimento

## Erros

Mensagens devem ser:

- Claras
- Curtas
- Objetivas

---

# Acessibilidade

O agent deve:

- Utilizar aria-label quando necessário
- Garantir contraste adequado
- Permitir navegação por teclado
- Utilizar labels corretamente
- Garantir foco visível

---

# React

## Regras

- Utilizar componentes funcionais
- Utilizar hooks
- Evitar componentes gigantes
- Separar responsabilidades
- Criar componentes reutilizáveis

## NÃO FAZER

- Class components
- Props drilling excessivo
- Lógica gigante dentro do JSX

---

# FastAPI

## Regras

- Utilizar tipagem
- Utilizar Pydantic
- Separar camadas
- Utilizar dependency injection
- Padronizar responses

---

# API Responses

## Success

```json
{
  "success": true,
  "data": {}
}
```

## Error

```json
{
  "success": false,
  "message": "Descrição do erro"
}
```

---

# Organização de Código

## Frontend

Separar:

- components
- pages
- hooks
- services
- layouts
- utils

## Backend

Separar:

- routers
- services
- repositories
- schemas
- models

---

# Convenções

## Componentes React

```txt
PascalCase
```

Exemplo:

```txt
UserCard.jsx
DashboardLayout.jsx
```

## Hooks

```txt
camelCase iniciando com use
```

Exemplo:

```txt
useAuth.js
useFetch.js
```

## Variáveis

```txt
camelCase
```

## Constantes

```txt
UPPER_CASE
```

---

# Performance

O agent deve:

- Evitar renderizações desnecessárias
- Utilizar lazy loading quando necessário
- Evitar requisições duplicadas
- Evitar componentes pesados
- Otimizar listas grandes

---

# Segurança

O agent deve:

- Validar inputs
- Sanitizar dados
- Nunca expor secrets
- Nunca hardcodar tokens
- Utilizar autenticação JWT corretamente

---

# Regra Principal

Toda nova tela, componente ou funcionalidade deve parecer uma continuação natural do sistema já existente.

O usuário nunca deve perceber diferenças visuais ou arquiteturais entre funcionalidades antigas e novas.
