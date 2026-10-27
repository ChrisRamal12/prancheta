# Prancheta — carreira de treinador no futebol brasileiro

Jogo web de "modo carreira" do futebol brasileiro: a agilidade do Brasfoot com a profundidade do Football Manager. Começa em **janeiro de 2026** com o calendário completo (estaduais, Séries A–D, Copa do Brasil, Libertadores, Sul-Americana, regionais, Copinha, Sub-20, Copa do Mundo de 48 seleções, datas FIFA) e elencos reais. Solo ou **multiplayer assíncrono entre amigos** (até ~8 humanos no mesmo mundo, cada um com um clube e, se quiser, uma seleção).

- Especificação e decisões: [SPEC.md](SPEC.md) · arquitetura: [docs/ARQUITETURA.md](docs/ARQUITETURA.md) · andamento: [docs/PROGRESSO.md](docs/PROGRESSO.md)

## Estrutura

```
packages/engine   motor determinístico em TypeScript puro (sem DOM/IO) + testes Vitest
packages/data     schemas zod, seeds JSON versionados, construtor do mundo, assets procedurais
apps/web          React + Vite + Tailwind + Zustand; o motor roda num Web Worker
scripts/          importação de dados, simulação de 20 temporadas, download local de imagens
supabase/         migrations SQL (tabelas, RLS, RPCs das regras de avanço) e Edge Function de cadastro
e2e/              testes Playwright (solo e multiplayer com 2 contas)
```

## Setup

Requisitos: Node 22+ e npm.

```bash
npm install
```

```bash
npm run dev
```

Abre em http://localhost:5173. Sem variáveis de ambiente o jogo funciona no **modo solo** (saves no IndexedDB do navegador, com backup/importação de arquivo).

Comandos de verificação:

| Comando | O que faz |
|---|---|
| `npm run build` | typecheck dos 3 pacotes + build de produção do web |
| `npm run lint` | ESLint (inclui as regras de determinismo do motor: proíbe `Math.random`, `Date.now`, `Math.exp/log/pow/sin/cos`…) |
| `npm test` | Vitest: motor (RNG, tabelas, partida, lockstep, temporada completa com 2 humanos) e dados (zod, consistência, calibração) |
| `npm run test:e2e` | Playwright: carreira solo e liga com 2 treinadores (precisa do Supabase, ver abaixo) |
| `npm run sim:20` | 20 temporadas só com IA, com dados reais; imprime economia, nível, gols e campeões por ano |
| `npm run temporada:humanos` | temporada 2026 inteira com 2 treinadores humanos pelo caminho do multiplayer; confere se todas as competições terminam |
| `URL=<deploy> TEMPORADA=1 npx playwright test e2e/temporada-liga.spec.ts` | 2 contas reais jogam a temporada 2026 inteira numa liga do site publicado (~10 min) |

## Dados (importação)

Os seeds ficam em `packages/data/seeds/*.json` e já estão no repositório (coletados em 21/10/2026; data, fonte e licença em `meta.json`). Para atualizar:

```bash
npm run import:data
```

- **Fontes:** Wikipedia em inglês (CC BY-SA — participantes de 2026, seções *Current squad*, convocações) e Wikidata (CC0 — nascimento, posição, altura, pé, jogos pela seleção, "fama" por sitelinks). O cache HTTP fica em `scripts/.cache/` (ignorado pelo git).
- **Contratos, salários e valores** não têm fonte livre: são estimados de forma determinística e marcados `estimado`.
- Clubes sem elenco na fonte (parte da Série C/D e estaduais menores) são completados com jogadores **gerados** (`gerado: true`).
- Atributos calibrados por nível do clube/liga × fama × jogos pela seleção × idade/posição (`scripts/import/calibracao.ts`), depois refinados por `scripts/import/enriquecer.ts`: posição do infobox da Wikipedia, jogos pela seleção principal e gols por jogo no clube atual (infobox) e popularidade atual (visualizações da Wikipedia nos últimos 60 dias, como percentil dentro do elenco).
- O topo mundial e os destaques do Brasileirão têm overall/posição de referência em `scripts/import/curadoria.ts` (lista editável; quem não está nela fica no máximo com 84).
- Só o enriquecimento + curadoria + imagens: `npm run import:enriquecer`.
- Toda saída é validada pelos schemas zod de `packages/data/src/schema.ts`; `npm test` revalida.
- Para conferir o mundo gerado: `npx tsx scripts/build-world.ts 120` (cria o mundo e simula 120 dias).

## Editor de elencos

No modo solo, menu **Editor de elencos**: corrige nome, apelido, posição, atributos, potencial, nacionalidade e clube de jogadores, e nome, sigla, cores, reputação, torcida e estádio de clubes.

- No modo solo a correção vale no seu mundo e fica salva localmente.
- Nas ligas entre amigos o editor fica **travado** (na interface e no servidor, migration `0005_travar_editor.sql`): o mundo é compartilhado e ninguém altera elencos no meio da disputa. Para corrigir dados de uma liga, use o `overrides.json` abaixo antes de criá-la.
- **Baixar overrides.json** exporta as correções. Coloque o arquivo em `packages/data/seeds/overrides.json` e faça commit: todo mundo novo (solo, ligas, scripts e `sim:20`) já nasce com elas.

## Escudos e fotos reais

Por padrão o navegador carrega escudos e fotos reais direto do Wikimedia (Commons e Wikipedia em inglês): `packages/data/seeds/assets-remotos.json` guarda **só as URLs** das miniaturas (gerado por `scripts/import/assets-remotos.ts`), nenhuma imagem entra no repositório. Hoje: ~1.090 escudos e ~5.200 fotos. Sem imagem, o jogo usa o fallback procedural (escudo SVG e rosto gerados a partir do id).

**Mais fotos (API-Football):** crie uma conta grátis em api-football.com, coloque a chave em `scripts/.env` (ignorado pelo git) como `APIFOOTBALL_KEY=sua-chave` e rode `npm run import:fotos`. O script casa os elencos da API com os do jogo e guarda só os IDs das fotos em `assets-remotos.json`; tudo fica em cache e, se o limite diário acabar, é só rodar de novo no dia seguinte. `npm run import:escudos` faz o mesmo com os escudos (logo padronizado da API como primeira opção, o do Wikimedia como reserva). Se rodar `scripts/import/assets-remotos.ts` de novo, rode os dois depois: ele recria o arquivo só com o Wikimedia.

Para ter as imagens offline na sua máquina (elas têm prioridade sobre as remotas):

```bash
npm run assets:local
```

O script baixa escudos e fotos disponíveis no Wikimedia Commons para `apps/web/public/assets-local/` (com `manifest.json`). Essa pasta é **ignorada pelo git**: as imagens reais nunca entram no repositório nem no deploy. Também dá para colocar arquivos manualmente: `assets-local/clubes/<id-do-clube>.png` e `assets-local/jogadores/<id-do-jogador>.jpg`, registrando-os no `manifest.json`. Respeite a licença de cada imagem (muitos escudos são marcas registradas; uso privado).

## Multiplayer (Supabase)

O servidor não simula o mundo: guarda ligas, membros, turnos, comandos ordenados, prontos/trava/forçar, chat e snapshots. Cada cliente roda o mesmo motor determinístico e publica o hash do estado a cada turno (alerta de divergência + ressincronização por snapshot).

1. Crie um projeto no Supabase (plano gratuito serve).
2. Aplique as migrations e publique a função de cadastro:
   ```bash
   npx supabase link --project-ref SEU_REF
   ```
   ```bash
   npx supabase db push
   ```
   ```bash
   npx supabase functions deploy cadastro --no-verify-jwt
   ```
3. Copie `apps/web/.env.example` para `apps/web/.env.local` e preencha `VITE_SUPABASE_URL` e `VITE_SUPABASE_ANON_KEY` (chave *publishable*/anon — é pública por design; a segurança está nas políticas RLS e nas RPCs).

Regras (validadas em RPC no Postgres): o turno avança quando **mais da metade** dos treinadores ativos marca "Pronto"; o admin pode **travar** o avanço pela maioria, **forçar** o avanço, **agendar o avanço automático** (a cada 30 min a 1 dia, ou em horários fixos como 13:00 e 14:00 — roda no servidor via `pg_cron`, mesmo com todos offline), deixar a liga **pública no lobby** ou privada, com **senha** opcional e limite de vagas, mudar o modo (clube + seleção ou exclusivo), expulsar, baixar backup (log completo de comandos) e restaurar numa liga nova. Cada clube e cada seleção só pode ter um humano. Lobby com as ligas públicas, convite por link (`/#/convite/CODIGO`, dispensa a senha), chat em tempo real e aviso de "dia de rodada".

## Novidades (changelog no jogo)

A tela **Novidades** (`/#/novidades`, botão na tela inicial e no menu do jogo) lê `apps/web/src/novidades.ts`. Ao publicar uma atualização, acrescente uma entrada **no topo** da lista com um `id` novo: quem ainda não viu recebe uma faixa "Atualização: …" no início e no painel até abrir a tela.

## Deploy (Vercel)

`vercel.json` já define build (`npm run build`) e saída (`apps/web/dist`). Configure as duas variáveis `VITE_SUPABASE_*` no projeto da Vercel (Production) e publique:

```bash
npx vercel deploy --prod
```

## Determinismo (para quem for mexer no motor)

O estado do mundo é função pura de `(seed, seeds de dados, log ordenado de comandos)`. Por isso o motor não usa `Math.random`/`Date`/funções transcendentais nativas (há `dexp`, `dlog`, `dpow` próprios), usa RNG xoshiro128** com sub-streams por chave e datas inteiras (dias desde 01/01/2026). O lint barra violações e o teste de lockstep compara hashes de mundos simulados em paralelo.

## Licenças dos dados

Dados derivados da Wikipedia (CC BY-SA 4.0, com atribuição aos autores dos artigos) e da Wikidata (CC0). Projeto privado, sem monetização.
