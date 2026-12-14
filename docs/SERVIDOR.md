# Servidor local

Código em `apps/server/src`. Entrada: `index.ts` (sobe o `Bun.serve` em `127.0.0.1`). App Hono montado em `app.ts`, testável sem rede via `app.request`.

## Configuração (`config/env.ts`)

| Variável | Padrão | Uso |
|---|---|---|
| `CONFIGIT_PORT` | `4319` | Porta HTTP |
| `CONFIGIT_DATA_DIR` | `~/.configit` | Pasta do banco |
| `CONFIGIT_ADMIN_TOKEN` | obrigatório, 32+ caracteres | Autentica a interface no `/v1` |
| `CONFIGIT_SKILL_DIRS` | `~/.claude/skills`, `~/.agents/skills`, `~/.codex/skills`, `~/.cursor/skills` | Pastas de skills separadas por vírgula, em ordem de prioridade |
| `CONFIGIT_PARENT_STDIN` | ausente | Com `1`, encerra quando o stdin fecha (usado pelo app desktop) |

## Autenticação

- **Admin (`/v1/*`)**: `Authorization: Bearer <CONFIGIT_ADMIN_TOKEN>`, comparado em tempo constante (`shared/crypto.ts`).
- **Agentes (`/mcp`)**: `Authorization: Bearer cit_...`. A chave tem 32 bytes aleatórios em base64url com prefixo `cit_`. O banco guarda só o SHA-256 da chave e os 10 primeiros caracteres (para exibir). A chave completa aparece uma única vez, na resposta da criação.
- Chave revogada deixa de autenticar na hora. Cada uso válido atualiza `last_used_at`.

## Rotas

| Método | Rota | Auth | Resposta |
|---|---|---|---|
| GET | `/health` | nenhuma | `{ ok, version }` |
| GET | `/v1/agents` | admin | `{ agents: Agent[] }`, ativos primeiro |
| POST | `/v1/agents` | admin | body `{ name }` (1 a 60 caracteres) → `201 { agent, key }` |
| DELETE | `/v1/agents/:id` | admin | `{ agent }`, ou 404 se não existe ou já está revogado |
| GET | `/v1/activity?limit=` | admin | `{ activity: ActivityEntry[] }`, mais recentes primeiro, `limit` de 1 a 500 (padrão 100) |
| GET | `/v1/activity/summary?since=` | admin | `{ hours, tools }` desde `since` (ms): chamadas e erros por agente e hora cheia (`hourStart` em ms, UTC), e chamadas por agente e ferramenta, da mais usada para a menos |
| GET | `/v1/skills` | admin | `{ skills: Skill[] }`: id, nome, descrição, pasta de origem, caminho, `usesWeek` (leituras pelo `skill_ler` nos últimos 7 dias) e `lastUsedAt` |
| GET/POST/DELETE | `/mcp` | agente | MCP Streamable HTTP |

Erros seguem `{ error: { code, message } }`, mapeados em `shared/errors.ts` (`UNAUTHORIZED` 401, `NOT_FOUND` 404, `INVALID_INPUT` 400, `INTERNAL` 500). Erro inesperado vai para o log com `console.error('[server]', ...)` e o cliente recebe só a mensagem genérica.

## Endpoint MCP (`modules/mcp`)

- Modo stateless: cada requisição cria um `McpServer` e um `WebStandardStreamableHTTPServerTransport` com `sessionIdGenerator: undefined` e resposta em JSON. Não há sessão em memória.
- O agente autenticado é passado para `createMcpServer`, então toda ferramenta sabe quem está chamando.
- Toda ferramenta é registrada com o embrulho `tracked`, que grava uma linha em `activity` (agente, ferramenta, ok/erro, duração), inclusive quando a ferramenta lança exceção.

### Ferramentas

| Nome | O que faz |
|---|---|
| `configit_status` | Devolve versão do servidor, tempo no ar e nome do agente conectado |
| `skills_listar` | Lista as skills das pastas dos agentes: nome, descrição e pasta |
| `skill_ler` | Recebe `name` e devolve o SKILL.md, o caminho da pasta e os arquivos de apoio. Grava o nome da skill em `activity.target` |

### Skills (`modules/skills/skills.catalog.ts`)

- Lê as pastas a cada chamada, sem cache: skill criada ou apagada aparece na hora. Pasta inexistente é ignorada.
- Skill é toda subpasta com `SKILL.md`. Nome e descrição vêm do cabeçalho YAML (linha única, aspas ou bloco `>`/`|`); sem `name`, vale o nome da pasta.
- Mesmo nome em duas pastas: as duas aparecem na lista, e o `skill_ler` entrega a da pasta que vem primeiro em `CONFIGIT_SKILL_DIRS`.
- O nome pedido pelo agente só é comparado com o catálogo, nunca vira caminho. SKILL.md limitado a 256 KB e a lista de arquivos a 200, sem `.git`, `node_modules` e ocultos.
- Ainda não há permissão por agente: toda chave ligada enxerga todas as skills.

## Banco (`db/connection.ts`)

SQLite com `journal_mode = WAL` e `foreign_keys = ON`. Migrações são uma lista de SQL em `MIGRATIONS`, aplicadas em ordem e controladas por `PRAGMA user_version`. Para mudar o schema, **acrescente** um item ao final da lista. Nunca edite uma migração que já existe, porque bancos já criados não a rodam de novo.

| Tabela | Colunas |
|---|---|
| `agents` | `id`, `name`, `key_hash` (único), `key_prefix`, `created_at`, `last_used_at`, `revoked_at` |
| `activity` | `id`, `agent_id` → `agents.id`, `tool`, `target` (alvo da chamada, ex.: nome da skill), `ok`, `duration_ms`, `created_at` (índice por data) |

Datas em milissegundos desde a época (Unix).

## Testes

`apps/server/test/app.test.ts`: CORS, autenticação admin, ciclo de vida das chaves e fluxo MCP completo com o cliente oficial do SDK (listar e chamar ferramenta, registro de atividade, chave revogada). `apps/server/test/skills.test.ts`: leitura do cabeçalho, catálogo com pastas temporárias (prioridade, pasta sem SKILL.md, pasta inexistente), `skills_listar` e `skill_ler` pelo MCP, nome inválido e contagem de uso. Rodam com banco `:memory:`.
