# Arquitetura

ConfigIT é um app desktop que roda, na máquina de cada pessoa, um servidor MCP local. Todos os agentes de IA da máquina (Claude Code, Codex, Cursor e outros) se conectam a esse único endpoint e passam a enxergar as mesmas ferramentas e o mesmo contexto. Não existe servidor compartilhado: cada pessoa tem o seu ConfigIT, com dados próprios.

Inspiração de conceito: runelay (licença FSL-1.1-MIT). O código do ConfigIT é próprio, não um fork.

## Peças

| Peça | Pasta | Tecnologia |
|---|---|---|
| Servidor local (API admin + endpoint MCP) | `apps/server` | Bun, Hono, `@modelcontextprotocol/sdk`, SQLite (`bun:sqlite`), Zod |
| App desktop (janela + ciclo de vida do servidor) | `apps/desktop/src-tauri` | Tauri 2 (Rust) |
| Interface | `apps/desktop/src` | React 19, Vite, Tailwind 4 |
| Empacotamento do servidor | `scripts/build-server.ts` | `bun build --compile` |

## Fluxo

```
Agente (Claude Code, Cursor...) ──Bearer cit_...──▶ http://127.0.0.1:4319/mcp
Interface (webview)            ──Bearer admin───▶ http://127.0.0.1:4319/v1/*
App Tauri ──inicia/encerra──▶ configit-server (sidecar)
```

1. Ao abrir, o Tauri gera um token de administrador aleatório (32 bytes) e inicia o servidor passando porta, pasta de dados e token por variável de ambiente (`apps/desktop/src-tauri/src/lib.rs`).
2. A interface pede `server_info` ao Rust (comando Tauri), recebe URL e token, e espera o `/health` responder (`apps/desktop/src/lib/api.ts`).
3. O token de administrador vive só na memória: muda a cada abertura do app e nunca vai para disco.

## Ciclo de vida do servidor

- Em desenvolvimento (`debug_assertions`), o Rust roda `bun apps/server/src/index.ts`. No app empacotado, roda o binário `configit-server` que fica ao lado do executável principal.
- Ao fechar o app (`RunEvent::Exit`), o Rust mata o processo do servidor.
- Se o app travar ou for morto sem fechar direito, o servidor encerra sozinho: ele é iniciado com stdin em pipe e `CONFIGIT_PARENT_STDIN=1`, e sai quando o stdin fecha. Funciona igual em Mac, Windows e Linux.
- No Windows o servidor é iniciado com `CREATE_NO_WINDOW` para não abrir console.

## Dados

- Pasta de dados: a `app_data_dir` do Tauri para o identificador `com.configit.app` (no Mac, `~/Library/Application Support/com.configit.app/`). Sem o app, o padrão do servidor é `~/.configit`.
- Banco: `configit.db` (SQLite em WAL). Detalhes em [SERVIDOR.md](SERVIDOR.md).

## Pontos de atenção

- A porta é fixa (4319) porque as configurações coladas nos agentes apontam para ela. Se outra coisa ocupar a porta, o servidor não sobe.
- O servidor escuta só em `127.0.0.1`. Não expor em `0.0.0.0` sem antes repensar a autenticação.
- A CSP do webview (`tauri.conf.json`) libera `connect-src` só para `http://127.0.0.1:4319`. Mudou a porta, muda a CSP.
- O CORS do servidor (`apps/server/src/app.ts`, `DESKTOP_ORIGINS`) aceita apenas as origens do webview do Tauri (`tauri://localhost` no Mac e Linux, `http://tauri.localhost` no Windows) e o Vite de desenvolvimento (`http://localhost:1420`). Ele vale para o app inteiro, inclusive o `/health`, que a interface consulta na abertura.
