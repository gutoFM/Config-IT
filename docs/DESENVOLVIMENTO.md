# Desenvolvimento e build

## Pré-requisitos

- Bun 1.4+ (`npm install -g --allow-scripts=bun bun`, quando o Homebrew recusar).
- Rust estável (o Tauri compila o shell nativo).
- Node não é necessário para rodar, só se usar o npm para instalar o Bun.

## Comandos (na raiz)

| Comando | O que faz |
|---|---|
| `bun install` | Instala as dependências de todo o workspace (`apps/*`) |
| `bun run dev` | Abre o app em modo desenvolvimento: Vite com hot reload e servidor rodando direto do TypeScript |
| `bun run test` | Testes do servidor |
| `bun run typecheck` | Typecheck de servidor e interface |
| `bun run build:server` | Compila o servidor em `apps/desktop/src-tauri/binaries/configit-server-<target-triple>` |
| `bun run build` | Compila o servidor e gera os instaladores do sistema atual em `apps/desktop/src-tauri/target/release/bundle/` |

Para rodar só o servidor: `CONFIGIT_ADMIN_TOKEN=$(openssl rand -hex 32) bun --cwd apps/server dev`.

## Sidecar

O Tauri embute o servidor via `bundle.externalBin: ["binaries/configit-server"]` e exige o arquivo com o sufixo do target triple do Rust. `scripts/build-server.ts` lê o triple de `rustc --print host-tuple` (ou `--target=<triple>`) e traduz para o alvo do Bun. Alvos suportados: macOS arm64 e x64, Linux x64 e arm64, Windows x64.

O binário do servidor carrega o runtime do Bun inteiro, por isso pesa cerca de 85 MB sem compressão (o `.dmg` final fica em torno de 40 MB).

## Multiplataforma

Cada instalador precisa ser gerado no próprio sistema (ou num runner de CI dele): `.app`/`.dmg` no Mac, `.msi`/`.exe` no Windows, `.deb`/`.AppImage`/`.rpm` no Linux. Sem assinatura de código, o macOS e o Windows mostram aviso de desenvolvedor não identificado na primeira abertura.

## Ícone do app

Fonte: `design/app-icon.html`. Para regenerar depois de mudar o desenho:

1. Gerar o PNG de 1024 px com fundo transparente (Chrome headless):
   `"/Applications/Google Chrome.app/Contents/MacOS/Google Chrome" --headless=new --default-background-color=00000000 --window-size=1024,1024 --screenshot="$PWD/design/app-icon.png" "file://$PWD/design/app-icon.html"`
2. Gerar os ícones de cada plataforma: `bunx tauri icon ../../design/app-icon.png` dentro de `apps/desktop`.
3. Apagar `src-tauri/icons/android` e `src-tauri/icons/ios`, que o comando cria e o projeto não usa.

O tremor do traço vem de um filtro SVG rasterizado; ainda não é contorno vetorial.
