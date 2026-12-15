# Interface e identidade

Identidade decidida pelo dono: caloroso e artesanal na marca, técnico e sóbrio na interface. A referência completa (decisões, proibições, contrastes medidos) fica no vault, em `Documentações/Design/Projetos/ConfigIT.md`.

## Nome e logo

- Grafia: **ConfigIT**, com o "IT" na cor de destaque. O nome do produto no Tauri (`productName`) e o título da janela seguem essa grafia.
- Símbolo: régua de tomadas em pé, com interruptor no topo e duas tomadas de três furos (padrão brasileiro).
- Dentro do app não há logo desenhada: a própria barra lateral é a régua em pé (ver Interior).
- Ícone do app: fonte em `design/app-icon.html` (traço com tremor, placa de 824 px numa tela de 1024). Os arquivos em `apps/desktop/src-tauri/icons/` são gerados a partir dele (ver [DESENVOLVIMENTO.md](DESENVOLVIMENTO.md)).

## Tokens (`apps/desktop/src/styles.css`, bloco `@theme`)

| Token | Valor | Uso |
|---|---|---|
| `bg` | `#0b0b0c` | fundo da janela |
| `surface` / `surface-2` / `surface-3` | `#131315` / `#1a1a1d` / `#232327` | corpo da régua e cartões / interruptor / plugue ativo, dica e furos |
| `line-2` | tinta a 14 % | contorno da régua, das tomadas e dos campos |
| `faint` | `#6e6e75` | só decoração (eixo, ícone de tomada parada); 3,67:1, nunca texto essencial |
| `plug` / `wire` | `#26262b` / `#3a3a40` | face do plugue / cabo, fio e barras de volume |
| `line` | tinta a 8 % | bordas finas; profundidade vem dos degraus, sem sombra |
| `ink` | `#ededef` | texto principal e botão principal (com texto em `bg`) |
| `muted` | `#9a9aa1` | texto de apoio |
| `accent` | `#e6dcc4` | creme da fita crepe: "IT" do nome, fitas (item ativo, nome de agente, filtro escolhido) e ilustrações. Não usar em botão nem em status |
| `ok` / `danger` | `#6fbf8e` / `#e5736b` | só com significado (status ligado, sucesso, erro) |
| `radius-card` / `radius-control` | 14 px / 6 px | cartões / botões, campos e itens de menu (`rounded-card`, `rounded-control`) |

Fontes: IBM Plex Sans (400, 500, 600) e IBM Plex Mono (400), embutidas pelo `@fontsource` em `main.tsx`, sem depender de rede. O peso 600 fica para o nome.

Foco: `:focus-visible` com contorno de 2 px na tinta e 2 px de afastamento, para todos os elementos.

Só o tema escuro existe no app. O tema claro está desenhado (tokens no arquivo de preferências do vault), mas não foi implementado.

## Componentes de identidade

- **Estado vazio** (`components/illustrations/EmptyAgents.tsx`): régua com uma fita escrita e duas tracejadas, no traço da logo. O tremor é um filtro SVG (`feTurbulence` + `feDisplacementMap`) com id único por instância (`useId`). O traço feito à mão aparece só na marca e nos estados vazios; telas de trabalho ficam limpas.
- **Fita** (`components/Tape.tsx`): etiqueta escrita (creme) ou lugar que espera algo (tracejada). É o único calor da interface.

## Movimento

Tudo que aparece, some ou muda de lugar se move; nada troca de estado em salto.

- Tokens em `styles.css` (`@theme`): curva `--ease-fluid` (sai rápido e assenta devagar) e as animações `animate-enter` (bloco sobe 6 px e acende, 320 ms), `animate-pop` (menu, dica e troca de ícone, 180 ms), `animate-tape` (fita colada, 260 ms) e `animate-draw` (cabo desenhado, 520 ms).
- As animações usam as propriedades `translate` e `scale` soltas, não `transform`, para não brigar com a inclinação das fitas nem com o centralizado (`-translate-x-1/2`).
- Abrir e fechar altura: `components/Collapse.tsx` (linha do grid de 0fr a 1fr, sem medir em JS; fechado fica `inert`). Usado na confirmação do Desligar, que recolhe o botão e abre a caixa no mesmo lugar, e nos avisos de erro.
- Troca de tela, de agente no painel e de skill no detalhe: o bloco recebe `key` novo e entra com `animate-enter`. Linhas novas da Atividade entram com atraso de 25 ms por linha (máximo 12).
- Movimento reduzido no sistema: todas as durações caem para 1 ms.

## Interior: a régua é a interface

A marca não fica só na logo: cada tela é um objeto da régua.

- **Janela sem barra de título** (`tauri.conf.json`, `titleBarStyle: Overlay`): no Mac os botões da janela ficam sobre o conteúdo e o nome do app não se repete. A faixa do topo (`--titlebar-h`, 44 px no Mac, 18 px nos outros sistemas, definida por `data-platform` em `main.tsx`) é a área de arrasto (`data-tauri-drag-region`, que precisa da permissão `core:window:allow-start-dragging`).
- **Barra lateral** (`components/Rail.tsx`): régua em pé de 84 px, sem linha de separação. O interruptor no topo mostra o servidor (verde ligado, cinza ligando, vermelho desligado). Cada item é uma tomada; o ativo é o plugue encaixado, com contorno na tinta e a fita do nome saindo para o lado. Passar o mouse ou focar pelo teclado mostra a dica com o nome. Conectores e Configurações aparecem como "em breve" até existirem no servidor.
- **Agentes** (`views/AgentsView.tsx`, `components/PowerStrip.tsx`): régua deitada com no mínimo 6 tomadas (cresce com os agentes). Cada agente ligado é um plugue com fita e luz: verde se chamou nos últimos 5 minutos, vermelha se também falhou nesta hora, cinza parada. Tomada livre tem fita tracejada "+ ligar" e abre o formulário. Só o plugue selecionado tem cabo, que desce até a porta do painel de detalhe (chamadas por hora hoje, ferramentas mais usadas, Desligar). A chave aparece só no painel logo após a criação. Botão direito num plugue abre o menu (`components/ContextMenu.tsx`: Ver detalhes, Desligar). Desligar pede confirmação dentro do painel: o app desktop não tem `window.confirm`, então nenhuma ação pode depender dele.
- **Atividade** (`views/ActivityView.tsx`): o fio. Total do dia, barras por hora e falhas no topo; cada chamada é um nó no fio, agrupada em "agora", "na última hora", "hoje" e "antes de hoje"; filtros por agente em fita.
- **Memória** (`views/MemoryView.tsx`): caderno. À esquerda o índice (nota nova no topo, fixadas com marcador creme); à direita a página pautada com margem vermelha, onde título e texto usam a altura da pauta (32 px) e apoiam nas linhas. As etiquetas são abas em fita na borda do caderno e filtram o índice. Rodapé com autoria, edição e leituras por agentes, mais Fixar, Editar e Apagar (confirmação que abre com `Collapse`). Edição na própria página.
- **Skills** (`views/SkillsView.tsx`, `lib/skills.ts`): painel perfurado com um trilho por pasta de origem e o nome da pasta fixo no topo enquanto rola. Cada skill é uma etiqueta pendurada com a barra de uso da semana; sem uso fica apagada. O painel rola sem barra; só a borda que ainda esconde conteúdo fica esmaecida (no topo, nada esmaece), e as etiquetas surgem ao entrar na área visível (`IntersectionObserver`, desligado com movimento reduzido). Busca sem acento por nome e descrição, filtros em fita (todas, mais usadas, sem uso há 30 dias) e detalhe com caminho, pastas repetidas e "Abrir pasta" (`revealItemInDir` do plugin opener).
- Números do dia vêm de `GET /v1/activity/summary` (ver [SERVIDOR.md](SERVIDOR.md)), agregados por hora local em `lib/activity.ts`.
- Protótipos das telas futuras (Conectores como espelhos de tomada, Skills como painel perfurado, com trilhos por pasta de origem quando são muitas, Configurações com o interruptor da régua) ficam no vault de design, em `Criacao_de_Conteudo/Design/ConfigIT/2026-12-12-interior/`.

## Ícones

Biblioteca própria em `apps/desktop/src/components/icons/`, família "tomada": contorno geométrico de 1,75 numa grade de 24, raio 2,5. A assinatura são os três furos da tomada brasileira (conectores, olho da chave) e o interruptor (configurações).

- Uso: `import { AgentesIcon } from "../components/icons/src"` e `<AgentesIcon size={18} />`. Sem `title`, o ícone é decorativo e fica oculto para leitor de tela.
- Cor: `currentColor`, seguindo o texto. O `icons.css` gerado não é importado, porque os nomes de variável dele não batem com os tokens do Tailwind. Item ativo: `text-accent` no ícone.
- Tamanhos: 18 na navegação, 16 em botões, 14 em ações pequenas (Copiar).
- Fonte: `icons.json` e `icon-style.json` na mesma pasta; os componentes em `src/`, o `svg/`, o `sprite.svg` e o `catalog.html` são gerados.
- Ícone novo: acrescentar em `icons.json`, validar e gerar com a skill `generate-icons` (`validate.py icons.json` e `build.py icons.json --out . --framework react`). Não editar os arquivos gerados à mão.

## Pontos de atenção

- O creme não serve como texto no tema claro (1,36:1 sobre branco); lá ele vira `#7a6540`.
- Não usar Lucide, Phosphor ou outra biblioteca de ícones: ícone novo entra na biblioteca própria (seção Ícones).
